class ParseEpubJob < ApplicationJob
  queue_as :default

  def perform(book)
    result = EpubParserService.parse(book.epub_file)

    data = { words: result.words, toc: result.toc }
    book.word_stream.attach(
      io: StringIO.new(data.to_json),
      filename: "#{book.id}_words.json",
      content_type: "application/json"
    )

    word_count = result.words.count { |w| w.is_a?(String) }
    book.update!(word_count: word_count)
  end
end
