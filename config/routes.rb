Rails.application.routes.draw do
  resource :session
  resources :passwords, param: :token
  resource :registration, only: [ :new, :create ]
  resource :settings, only: :update

  resources :books, only: [ :index, :show, :create, :destroy ] do
    resource :word_stream, only: :show, module: :books
    resource :position, only: :update, module: :books
  end

  root "books#index"

  get "up" => "rails/health#show", as: :rails_health_check
end
