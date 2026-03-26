import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = [
    "prefix", "orp", "suffix",
    "playButton", "wpmSlider", "wpmDisplay",
    "progress", "readTime", "controls", "pauseIndicator",
    "tocPanel", "tocList"
  ]

  static values = {
    wordStreamUrl: String,
    positionUrl: String,
    initialPosition: Number,
    initialWpm: Number,
    csrfToken: String
  }

  connect() {
    this.words = []
    this.position = this.initialPositionValue
    this.wpm = this.initialWpmValue
    this.isPlaying = false
    this.timer = null
    this.totalWords = 0
    this.chunkOffset = 0
    this.hasMore = false
    this.isFetchingChunk = false
    this.saveTimeout = null
    this.controlsTimeout = null
    this.toc = []
    this.tocVisible = false

    this.wpmSliderTarget.value = this.wpm
    this.updateWpmDisplay()

    this.boundKeyHandler = this.handleKeydown.bind(this)
    this.boundMouseHandler = this.showControls.bind(this)
    document.addEventListener("keydown", this.boundKeyHandler)
    document.addEventListener("mousemove", this.boundMouseHandler)

    this.fetchChunk(this.position).then(() => {
      this.displayCurrentWord()
      this.buildToc()
    })
  }

  disconnect() {
    clearTimeout(this.timer)
    clearTimeout(this.saveTimeout)
    clearTimeout(this.controlsTimeout)
    document.removeEventListener("keydown", this.boundKeyHandler)
    document.removeEventListener("mousemove", this.boundMouseHandler)
    this.savePosition()
  }

  // --- Actions ---

  togglePlay() {
    if (this.isPlaying) {
      this.pause()
    } else {
      this.play()
    }
  }

  play() {
    if (this.words.length === 0) return
    this.isPlaying = true
    this.playButtonTarget.innerHTML = "&#10074;&#10074;"
    this.pauseIndicatorTarget.textContent = ""
    this.scheduleAutoHideControls()
    this.tick()
  }

  pause() {
    this.isPlaying = false
    this.playButtonTarget.innerHTML = "&#9654;"
    clearTimeout(this.timer)
    this.showControls()
    this.savePosition()
  }

  skipBack() {
    this.position = Math.max(0, this.position - 10)
    this.ensureChunkLoaded().then(() => this.displayCurrentWord())
  }

  skipForward() {
    this.position = Math.min(this.totalWords - 1, this.position + 10)
    this.ensureChunkLoaded().then(() => this.displayCurrentWord())
  }

  changeWpm() {
    this.wpm = parseInt(this.wpmSliderTarget.value)
    this.updateWpmDisplay()
    this.updateReadTime()
  }

  increaseWpm() {
    this.wpm = Math.min(1000, this.wpm + 25)
    this.wpmSliderTarget.value = this.wpm
    this.updateWpmDisplay()
    this.updateReadTime()
  }

  decreaseWpm() {
    this.wpm = Math.max(100, this.wpm - 25)
    this.wpmSliderTarget.value = this.wpm
    this.updateWpmDisplay()
    this.updateReadTime()
  }

  showControls() {
    this.controlsTarget.style.opacity = "1"
    this.scheduleAutoHideControls()
  }

  // --- Core loop ---

  tick() {
    if (!this.isPlaying) return

    const localIndex = this.position - this.chunkOffset
    if (localIndex < 0 || localIndex >= this.words.length) {
      if (this.hasMore) {
        this.fetchChunk(this.position).then(() => this.tick())
      } else {
        this.pause()
        this.pauseIndicatorTarget.textContent = "End of book"
      }
      return
    }

    const item = this.words[localIndex]

    if (item && typeof item === "object" && item.type === "pause") {
      this.pause()
      this.position++
      this.showBreakScreen(item)
      return
    }

    this.displayWord(item)
    this.position++
    this.updateProgress()

    // Pre-fetch next chunk
    const chunkProgress = (this.position - this.chunkOffset) / this.words.length
    if (chunkProgress > 0.75 && this.hasMore && !this.isFetchingChunk) {
      this.prefetchNextChunk()
    }

    // Periodic position save
    if (this.position % 30 === 0) {
      this.debouncedSavePosition()
    }

    const delay = this.calculateDelay(item)
    this.timer = setTimeout(() => this.tick(), delay)
  }

  // --- Display ---

  displayWord(word) {
    if (!word || typeof word !== "string") {
      this.prefixTarget.textContent = ""
      this.orpTarget.textContent = ""
      this.suffixTarget.textContent = ""
      return
    }

    const orpIndex = this.getOrpIndex(word)
    this.prefixTarget.textContent = word.substring(0, orpIndex)
    this.orpTarget.textContent = word[orpIndex]
    this.suffixTarget.textContent = word.substring(orpIndex + 1)
  }

  displayCurrentWord() {
    const localIndex = this.position - this.chunkOffset
    if (localIndex >= 0 && localIndex < this.words.length) {
      const item = this.words[localIndex]
      if (typeof item === "string") {
        this.hideBreakScreen()
        this.displayWord(item)
      } else if (item && typeof item === "object" && item.type === "pause") {
        this.showBreakScreen(item)
      }
    }
    this.updateProgress()
  }

  showBreakScreen(item) {
    const label = item.pause_type === "chapter" ? "Chapter" : "Section"
    const title = item.title || label

    this.prefixTarget.textContent = ""
    this.orpTarget.textContent = ""
    this.suffixTarget.textContent = ""

    this.pauseIndicatorTarget.innerHTML = ""
    const labelSpan = document.createElement("span")
    labelSpan.className = "text-gray-600 text-xs uppercase tracking-widest block mb-2"
    labelSpan.textContent = label

    const titleSpan = document.createElement("span")
    titleSpan.className = "text-gray-300 text-xl block mb-3"
    titleSpan.textContent = title

    const hint = document.createElement("span")
    hint.className = "text-gray-600 text-xs block"
    hint.textContent = "Press Space to continue"

    this.pauseIndicatorTarget.appendChild(labelSpan)
    this.pauseIndicatorTarget.appendChild(titleSpan)
    this.pauseIndicatorTarget.appendChild(hint)
  }

  hideBreakScreen() {
    this.pauseIndicatorTarget.innerHTML = ""
  }

  getOrpIndex(word) {
    const len = word.length
    if (len <= 1) return 0
    if (len <= 3) return 0
    if (len <= 5) return 1
    if (len <= 9) return 2
    if (len <= 13) return 3
    return 4
  }

  calculateDelay(word) {
    let delay = 60000 / this.wpm

    if (typeof word === "string") {
      const lastChar = word[word.length - 1]
      if (".!?".includes(lastChar)) {
        delay *= 2.0
      } else if (",:;".includes(lastChar)) {
        delay *= 1.5
      }

      if (word.length > 8) {
        delay *= 1.2
      }
    }

    return delay
  }

  updateWpmDisplay() {
    this.wpmDisplayTarget.textContent = `${this.wpm} WPM`
  }

  updateProgress() {
    if (this.totalWords > 0) {
      const pct = ((this.position / this.totalWords) * 100).toFixed(1)
      this.progressTarget.textContent = `${pct}%`
      this.updateReadTime()
    }
  }

  updateReadTime() {
    const remaining = Math.max(0, this.totalWords - this.position)
    const minutes = remaining / this.wpm
    this.readTimeTarget.textContent = this.formatDuration(minutes)
  }

  formatDuration(minutes) {
    if (minutes < 1) return "< 1 min"
    if (minutes < 60) return `${Math.round(minutes)} min`
    const hours = Math.floor(minutes / 60)
    const mins = Math.round(minutes % 60)
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  }

  // --- Data fetching ---

  async fetchChunk(offset) {
    if (this.isFetchingChunk) return
    this.isFetchingChunk = true

    try {
      const url = `${this.wordStreamUrlValue}?offset=${offset}&limit=2000`
      const response = await fetch(url)
      if (!response.ok) return

      const data = await response.json()
      this.words = data.words
      this.totalWords = data.total
      this.chunkOffset = offset
      this.hasMore = data.has_more
      if (data.toc && data.toc.length > 0 && this.toc.length === 0) {
        this.toc = data.toc
      }
    } finally {
      this.isFetchingChunk = false
    }
  }

  async prefetchNextChunk() {
    const nextOffset = this.chunkOffset + this.words.length
    if (nextOffset >= this.totalWords) return

    this.isFetchingChunk = true
    try {
      const url = `${this.wordStreamUrlValue}?offset=${nextOffset}&limit=2000`
      const response = await fetch(url)
      if (!response.ok) return

      const data = await response.json()
      this.words = this.words.concat(data.words)
      this.hasMore = data.has_more
    } finally {
      this.isFetchingChunk = false
    }
  }

  async ensureChunkLoaded() {
    const localIndex = this.position - this.chunkOffset
    if (localIndex < 0 || localIndex >= this.words.length) {
      await this.fetchChunk(this.position)
    }
  }

  // --- Position saving ---

  savePosition() {
    fetch(this.positionUrlValue, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": this.csrfTokenValue
      },
      body: JSON.stringify({ position: this.position, wpm: this.wpm })
    })
  }

  debouncedSavePosition() {
    clearTimeout(this.saveTimeout)
    this.saveTimeout = setTimeout(() => this.savePosition(), 2000)
  }

  // --- Controls visibility ---

  scheduleAutoHideControls() {
    clearTimeout(this.controlsTimeout)
    if (this.isPlaying) {
      this.controlsTimeout = setTimeout(() => {
        this.controlsTarget.style.opacity = "0.15"
      }, 3000)
    }
  }

  // --- TOC ---

  toggleToc() {
    this.tocVisible = !this.tocVisible
    this.tocPanelTarget.classList.toggle("hidden", !this.tocVisible)
    if (this.tocVisible) {
      this.buildToc()
    }
  }

  buildToc() {
    if (this.toc.length === 0) return

    const list = this.tocListTarget
    list.innerHTML = ""
    const currentChapterIndex = this.getCurrentChapterIndex()

    this.toc.forEach((entry, i) => {
      const nextPosition = i < this.toc.length - 1 ? this.toc[i + 1].position : this.totalWords
      const chapterWords = nextPosition - entry.position
      const readTime = this.formatDuration(chapterWords / this.wpm)

      const li = document.createElement("li")
      const button = document.createElement("button")
      button.className = "w-full text-left px-4 py-2 hover:bg-gray-800 cursor-pointer flex items-center justify-between gap-2"

      if (i === currentChapterIndex) {
        button.className += " bg-gray-800"
      }

      const titleSpan = document.createElement("span")
      titleSpan.className = "text-sm truncate flex-1 " + (i === currentChapterIndex ? "text-white font-medium" : "text-gray-300")
      titleSpan.textContent = entry.title

      const timeSpan = document.createElement("span")
      timeSpan.className = "text-xs text-gray-500 whitespace-nowrap flex-shrink-0"
      timeSpan.textContent = readTime

      button.appendChild(titleSpan)
      button.appendChild(timeSpan)
      button.addEventListener("click", () => {
        this.jumpToPosition(entry.position)
        this.toggleToc()
      })
      li.appendChild(button)
      list.appendChild(li)
    })
  }

  getCurrentChapterIndex() {
    let current = 0
    for (let i = 0; i < this.toc.length; i++) {
      if (this.toc[i].position <= this.position) {
        current = i
      } else {
        break
      }
    }
    return current
  }

  jumpToPosition(position) {
    this.pause()
    this.position = position
    this.ensureChunkLoaded().then(() => this.displayCurrentWord())
  }

  // --- Keyboard ---

  handleKeydown(event) {
    switch (event.code) {
      case "Space":
        event.preventDefault()
        this.togglePlay()
        break
      case "ArrowLeft":
        event.preventDefault()
        this.skipBack()
        break
      case "ArrowRight":
        event.preventDefault()
        this.skipForward()
        break
      case "ArrowUp":
        event.preventDefault()
        this.increaseWpm()
        break
      case "ArrowDown":
        event.preventDefault()
        this.decreaseWpm()
        break
      case "KeyT":
        event.preventDefault()
        this.toggleToc()
        break
      case "Escape":
        if (this.tocVisible) {
          this.toggleToc()
        } else {
          window.location.href = this.element.querySelector("a[href*='books']")?.href || "/"
        }
        break
    }
  }
}
