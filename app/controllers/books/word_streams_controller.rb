module Books
  class WordStreamsController < ApplicationController
    def show
      book = Current.user.books.find(params[:book_id])

      unless book.word_stream.attached?
        render json: { error: "Still processing" }, status: :accepted
        return
      end

      data = JSON.parse(book.word_stream.download)
      words = data["words"]
      toc = data["toc"] || []

      offset = (params[:offset] || 0).to_i
      limit = (params[:limit] || 2000).to_i
      chunk = words[offset, limit] || []

      render json: {
        words: chunk,
        total: words.size,
        has_more: (offset + limit) < words.size,
        toc: toc
      }
    end
  end
end
