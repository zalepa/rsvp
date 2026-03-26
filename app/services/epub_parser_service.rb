class EpubParserService
  Result = Struct.new(:words, :toc, keyword_init: true)

  def self.parse(epub_attachment)
    new(epub_attachment).parse
  end

  def initialize(epub_attachment)
    @attachment = epub_attachment
  end

  def parse
    words = []
    toc = []

    @attachment.open do |tempfile|
      book = GEPUB::Book.parse(tempfile.path)

      book.spine.itemref_list.each_with_index do |itemref, index|
        item = book.manifest.item_list[itemref.idref]
        next unless item
        next unless item.media_type =~ /xhtml|html|xml/

        words << { "type" => "pause", "pause_type" => "chapter" } if index > 0

        content = item.content.force_encoding("UTF-8")
        doc = Nokogiri::HTML(content)
        doc.css("script, style").remove

        heading = doc.at("h1") || doc.at("h2") || doc.at("h3")
        title = heading&.text&.strip.presence
        if title
          toc << { "title" => title, "position" => words.size }
        end

        extract_text(doc.at("body") || doc, words)
      end
    end

    Result.new(words: words, toc: toc)
  end

  private

  def extract_text(node, words)
    node.children.each do |child|
      if child.text?
        child.text.split(/\s+/).each do |word|
          stripped = word.strip
          words << stripped unless stripped.empty?
        end
      elsif child.element?
        if child.name =~ /\Ah[1-6]\z/i
          words << { "type" => "pause", "pause_type" => "section" }
        end
        extract_text(child, words)
      end
    end
  end
end
