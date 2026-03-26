class SettingsController < ApplicationController
  def update
    Current.user.update!(default_wpm: params[:default_wpm].to_i.clamp(100, 1000))
    redirect_to books_path, notice: "Default WPM updated."
  end
end
