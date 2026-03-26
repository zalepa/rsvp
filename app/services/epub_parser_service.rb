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

        content = item.content.force_encoding("UTF-8")
        doc = Nokogiri::HTML(content)
        doc.css("script, style").remove

        heading = doc.at("h1") || doc.at("h2") || doc.at("h3")
        title = heading&.text&.strip.presence

        if index > 0
          words << { "type" => "pause", "pause_type" => "chapter", "title" => title }
        end

        toc << { "title" => title || "Chapter #{index + 1}", "position" => words.size } if index == 0 || title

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
          section_title = child.text.strip.presence
          words << { "type" => "pause", "pause_type" => "section", "title" => section_title }
        end
        extract_text(child, words)
      end
    end
  end
end
