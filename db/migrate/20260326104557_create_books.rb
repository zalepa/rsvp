class CreateBooks < ActiveRecord::Migration[8.1]
  def change
    create_table :books do |t|
      t.references :user, null: false, foreign_key: true
      t.string :title, null: false
      t.string :author
      t.integer :current_position, default: 0, null: false
      t.integer :last_wpm, default: 300, null: false
      t.integer :word_count

      t.timestamps
    end
  end
end
