class ChangeLastWpmDefaultOnBooks < ActiveRecord::Migration[8.1]
  def change
    change_column_null :books, :last_wpm, true
    change_column_default :books, :last_wpm, from: 300, to: nil
  end
end
