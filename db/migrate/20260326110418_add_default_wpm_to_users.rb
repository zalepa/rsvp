class AddDefaultWpmToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :default_wpm, :integer, default: 300, null: false
  end
end
