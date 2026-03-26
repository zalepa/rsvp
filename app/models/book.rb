class Book < ApplicationRecord
  belongs_to :user
  has_one_attached :epub_file
  has_one_attached :word_stream

  validates :title, presence: true
  validates :epub_file, presence: true
  validates :current_position, numericality: { greater_than_or_equal_to: 0 }
  validates :last_wpm, numericality: { in: 100..1000 }, allow_nil: true

  validate :epub_content_type, if: -> { epub_file.attached? }

  def processing?
    !word_stream.attached?
  end

  def effective_wpm
    last_wpm || user.default_wpm
  end

  def progress_percentage
    return 0 unless word_count&.positive?
    ((current_position.to_f / word_count) * 100).round(1)
  end

  def remaining_words
    return 0 unless word_count&.positive?
    [ word_count - current_position, 0 ].max
  end

  def remaining_read_time
    return nil unless word_count&.positive?
    minutes = remaining_words.to_f / effective_wpm
    format_duration(minutes)
  end

  def total_read_time
    return nil unless word_count&.positive?
    minutes = word_count.to_f / effective_wpm
    format_duration(minutes)
  end

  private

  def epub_content_type
    unless epub_file.content_type == "application/epub+zip"
      errors.add(:epub_file, "must be an ePub file")
    end
  end

  def format_duration(minutes)
    if minutes < 1
      "< 1 min"
    elsif minutes < 60
      "#{minutes.round} min"
    else
      hours = (minutes / 60).floor
      mins = (minutes % 60).round
      mins > 0 ? "#{hours}h #{mins}m" : "#{hours}h"
    end
  end
end
