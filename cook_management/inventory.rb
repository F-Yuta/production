
# 22158 古川雄太
require 'sinatra'
require 'active_record'
require 'yaml'

set :environment, :development

ActiveRecord::Base.configurations = YAML.load_file('database.yml')
ActiveRecord::Base.establish_connection :development

class Inventory < ActiveRecord::Base
    self.table_name = 'ingredata'
    has_many :recipes, foreign_key: 'ingredient_id'
    
    # 入荷単位から基本単位への変換
    def convert_to_base_unit(quantity, from_unit)
        # 同じ単位の場合
        return quantity if from_unit == self.base_unit
        
        # 入荷単位がkgかLで基本単位がgかmLの場合
        if (from_unit == 'kg' && self.base_unit == 'g') ||
           (from_unit == 'L' && self.base_unit == 'mL')
            return quantity * self.conversion_factor
        end
        
    end
    
    # 基本単位から表示単位への変換
    def convert_from_base_unit(quantity)
        quantity / self.conversion_factor.to_f
    end
    
    # 在庫を入荷単位で表示する
    def format_stock_display(current_stock, base_unit, conversion_factor, ingredient_unit)
        if base_unit == ingredient_unit
            # 変換しなくていいとき
            current_stock % 1 == 0 ? current_stock.to_i : current_stock
        else
            # 変換が必要なとき
            converted = current_stock / conversion_factor.to_f
            # 小数点以下が0の場合は整数で表示する
            converted % 1 == 0 ? converted.to_i : converted
        end
    end
end

# 製品データ
class Productsdata < ActiveRecord::Base
    self.table_name = 'productsdata'
    has_many :recipes, foreign_key: 'product_id'
end

# レシピデータ
class Recipe < ActiveRecord::Base
    self.table_name = 'recipe_items'
    belongs_to :product, class_name: 'Productsdata', foreign_key: 'product_id'
    belongs_to :ingredient, class_name: 'Inventory', foreign_key: 'ingredient_id'
end

# 在庫データ
class Stockdata < ActiveRecord::Base
    self.table_name = 'stockdata'
    belongs_to :ingredient, class_name: 'Inventory', foreign_key: 'ingredient_id'
end

# Sinatra設定
set :sessions,
expire_after: 7200,
    secret: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'

# 基本ページを情報編集ページとしてそこにリダイレクトさせる
get '/' do
    redirect to('/edit')
end

# 情報編集ページ
get '/edit' do
    @products = Productsdata.all
    @ingredients = Inventory.all

    erb :edit
end

# 入荷ページ
get '/arrival' do
    @stocks = Stockdata.all
    @ingredients = Inventory.all

    erb :arrival
end

# 生産ページ
get '/production' do
    @products = Productsdata.all
    @stocks = Stockdata.all

    erb :production
end

# 入荷の処理
get '/stocks' do
    # 在庫データを取得してJSONで返す
    content_type :json

    # 在庫データを取得し、表示用に変換
    stocks = Stockdata.all.map do |stock|
        ingredient = stock.ingredient
        {
            id: stock.id,   # 在庫データID
            ingredient_name: ingredient.ingrename,  # 材料名
            current_stock: stock.current_stock, # 現在の在庫
            # 表示用に変換
            display_stock: ingredient.format_stock_display(
                stock.current_stock,
                ingredient.base_unit, 
                ingredient.conversion_factor, 
                ingredient.unit
            ),
            unit: ingredient.unit
        }
    end

    stocks.to_json
end

# レシピ情報が変更されたときの処理
post '/edit/recipe/:recipe_id' do
    content_type :json

    # データを取得
    data = JSON.parse(request.body.read)
    recipe = Recipe.find_by(id: params[:recipe_id])

    if recipe.nil?  # レシピが見つからない場合
        return { status: 'error', message: 'レシピ情報が見つかりません' }.to_json
    end

    if recipe.update(amount: data['amount'])    # レシピ情報を更新
        { status: 'success', message: '材料数量を更新しました' }.to_json
    else    # レシピ情報の更新に失敗したらエラーを表示
        { status: 'error', message: recipe.errors.full_messages.join(', ') }.to_json
    end
end

# 製品価格が変更されたときの処理
post '/edit/price/:product_id' do
    content_type :json

    # データを取得
    data = JSON.parse(request.body.read)
    product = Productsdata.find_by(id: params[:product_id])

    if product.nil?
        return { status: 'error', message: '製品情報が見つかりません' }.to_json
    end

    if product.update(price: data['price'])    # 製品価格を更新
        { status: 'success', message: '価格を更新しました' }.to_json
    else    # 製品価格の更新に失敗したらエラーを表示
        { status: 'error', message: product.errors.full_messages.join(', ') }.to_json
    end
end

# 材料情報が変更されたときの処理
post '/edit/ingredient/:ingredient_id' do
    content_type :json

    # データを取得
    data = JSON.parse(request.body.read)
    ingredient = Inventory.find_by(id: params[:ingredient_id])

    if ingredient.nil? # 材料が見つからない場合
        return { status: 'error', message: '材料情報が見つかりません' }.to_json
    end

    if ingredient.update(quantity: data['quantity'], price: data['price'])    # 材料情報を更新
        { status: 'success', message: '材料情報を更新しました' }.to_json
    else   # 材料情報の更新に失敗したらエラーを表示
        { status: 'error', message: ingredient.errors.full_messages.join(', ') }.to_json
    end
end

# 入荷処理
post '/arrival/:id' do
    content_type :json

    # データを取得
    data = JSON.parse(request.body.read)
    stock = Stockdata.find_by(id: params[:id])

    if stock.nil?   # 在庫データが見つからない場合
        return { status: 'error', message: '在庫情報が見つかりません' }.to_json
    end

    ingredient = stock.ingredient
    lot_count = data['quantity'].to_f
    quantity = lot_count * ingredient.quantity
    from_unit = ingredient.unit

    if lot_count < 0 # 入荷ロット数が0未満の場合はエラーを返す
        return { status: 'error', message: '入荷ロット数は0以上である必要があります' }.to_json
    end

    # 入荷するときの単位からベースとして扱う単位に変換
    quantity_in_base_unit = ingredient.convert_to_base_unit(quantity, from_unit)

    # 在庫を更新
    new_stock = stock.current_stock + quantity_in_base_unit

    if stock.update(current_stock: new_stock)   # 在庫更新成功
        { status: 'success', message: "#{lot_count}ロット（#{quantity}#{from_unit}）を入荷しました" }.to_json
    else    # 在庫更新失敗
        { status: 'error', message: stock.errors.full_messages.join(', ') }.to_json
    end
end

# 生産処理
post '/produce/:product_id' do
    content_type :json

    # データを取得
    request_body = request.body.read
    data = request_body.empty? ? {} : JSON.parse(request_body)
    product = Productsdata.find_by(id: params[:product_id])

    if product.nil?  # 製品が見つからない場合
        return { status: 'error', message: '製品情報が見つかりません' }.to_json
    end

    batch_count = data['quantity'].to_i  # 生産回数

    if batch_count < 1  # 生産回数のフォームに1未満が入力された場合はエラーを返す
        return { status: 'error', message: '生産回数は1以上である必要があります' }.to_json
    end

    # まず全ての材料の在庫チェックを実行
    insufficient_materials = []
    
    product.recipes.each do |recipe|
        next if recipe.amount == 0  # 使用量が0の材料はスキップ

        ingredient = recipe.ingredient
        stock = Stockdata.find_by(ingredient_id: ingredient.id)

        if stock.nil?   # 在庫データが見つからない場合
            insufficient_materials << "#{ingredient.ingrename}（在庫情報が見つかりません）"
            next
        end

        # レシピの量を基本単位に変換
        recipe_amount_in_base_unit = ingredient.convert_to_base_unit(recipe.amount, recipe.unit)
        
        # 必要な材料の総量（生産回数分）
        total_needed = recipe_amount_in_base_unit * batch_count

        # 在庫チェック
        if stock.current_stock < total_needed
            # 不足している場合、詳細情報を収集
            display_stock = ingredient.format_stock_display(
                stock.current_stock,
                ingredient.base_unit,
                ingredient.conversion_factor,
                ingredient.unit
            )
            # 必要量の表示
            needed_display = ingredient.format_stock_display(
                total_needed,
                ingredient.base_unit,
                ingredient.conversion_factor,
                ingredient.unit
            )
            # 不足量の表示
            shortage = total_needed - stock.current_stock
            shortage_display = ingredient.format_stock_display(
                shortage,
                ingredient.base_unit,
                ingredient.conversion_factor,
                ingredient.unit
            )
            insufficient_materials << "#{ingredient.ingrename}（現在: #{display_stock}#{ingredient.unit}、必要: #{needed_display}#{ingredient.unit}、不足: #{shortage_display}#{ingredient.unit}）"
        end
    end

    # 不足している材料がある場合はエラーを返す
    if insufficient_materials.any?
        error_message = "材料が不足しています:\n" + insufficient_materials.join("\n")
        return { status: 'error', message: error_message }.to_json
    end

    # 各材料の在庫を減らす処理
    ActiveRecord::Base.transaction do
        product.recipes.each do |recipe|
            next if recipe.amount == 0  # 使用量が0の材料はスキップ

            ingredient = recipe.ingredient
            stock = Stockdata.find_by(ingredient_id: ingredient.id)

            # レシピの量を基本単位に変換
            recipe_amount_in_base_unit = ingredient.convert_to_base_unit(recipe.amount, recipe.unit)
            
            # 必要な材料の総量（生産回数分）
            total_needed = recipe_amount_in_base_unit * batch_count

            # 在庫を減らす
            new_stock = stock.current_stock - total_needed
            unless stock.update(current_stock: new_stock)
                raise ActiveRecord::Rollback, "#{ingredient.ingrename}の在庫更新に失敗しました"
            end
        end

        # 生産した個数
        produced_items = batch_count * product.manufac_num
        # 生産したときのメッセージ
        { status: 'success', message: "#{product.productname}を#{batch_count}回（#{produced_items}個）生産しました" }.to_json
    end
# 生産処理の例外処理
rescue ActiveRecord::Rollback => e
    { status: 'error', message: e.message }.to_json
end