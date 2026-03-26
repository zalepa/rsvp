module Books
  class PositionsController < ApplicationController
    def update
      book = Current.user.books.find(params[:book_id])
      book.update!(
        current_position: params[:position].to_i,
        last_wpm: params[:wpm].to_i
      )
      head :no_content
    end
  end
end
