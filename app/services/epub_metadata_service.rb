class EpubMetadataService
  def self.extract(uploaded_file)
    new(uploaded_file).extract
  end

  def initialize(uploaded_file)
    @uploaded_file = uploaded_file
  end

  def extract
    book = GEPUB::Book.parse(@uploaded_file.tempfile.path)
    {
      title: book.title&.to_s.presence,
      author: book.creator&.to_s.presence
    }
  rescue => e
    Rails.logger.warn("Failed to extract ePub metadata: #{e.message}")
    { title: nil, author: nil }
  end
end
