class BooksController < ApplicationController
  before_action :set_book, only: [ :show, :destroy ]

  def index
    @books = Current.user.books.order(updated_at: :desc)
  end

  def show
    render layout: "reader"
  end

  def create
    metadata = EpubMetadataService.extract(params[:epub_file])
    @book = Current.user.books.build(
      title: metadata[:title] || params[:epub_file].original_filename.sub(/\.epub\z/i, ""),
      author: metadata[:author]
    )
    @book.epub_file.attach(params[:epub_file])

    if @book.save
      ParseEpubJob.perform_later(@book)
      redirect_to books_path, notice: "Book uploaded! Processing..."
    else
      @books = Current.user.books.order(updated_at: :desc)
      flash.now[:alert] = @book.errors.full_messages.to_sentence
      render :index, status: :unprocessable_entity
    end
  end

  def destroy
    @book.destroy
    redirect_to books_path, notice: "Book removed."
  end

  private

  def set_book
    @book = Current.user.books.find(params[:id])
  end
end
