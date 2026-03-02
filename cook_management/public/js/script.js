function openTab(evt, tabName) {
  var i, tabcontent, tablinks;
  tabcontent = document.getElementsByClassName("tabcontent");
  for (i = 0; i < tabcontent.length; i++) {
    tabcontent[i].style.display = "none";
  }
  tablinks = document.getElementsByClassName("tablinks");
  for (i = 0; i < tablinks.length; i++) {
    tablinks[i].className = tablinks[i].className.replace(" active", "");
  }
  document.getElementById(tabName).style.display = "block";
  evt.currentTarget.className += " active";
}

// 在庫選択時のフォーム表示制御
function handleStockSelection(){
  const selectElement = document.getElementById('stock-select');
  const selectedOption = selectElement.options[selectElement.selectedIndex];
  
  if (selectElement.value === '') {
    // 商品を選択してくださいのときはフォームを非表示にする
    document.getElementById('arrival-form-container').style.display = 'none';
  } else {
    // 商品選択時：フォーム情報を更新して表示
    const stockId = selectElement.value;
    let stockNow = selectedOption.dataset.stockNow;
    const unit = selectedOption.dataset.unit;  // 基本単位（生産単位：g、mLなど）
    let quantity = selectedOption.dataset.quantity;  // 入荷数量
    const quantityUnit = selectedOption.dataset.quantityUnit;  // 入荷単位（kg、Lなど）
    const conversionFactor = parseInt(selectedOption.dataset.conversionFactor);  // 変換係数
    const price = selectedOption.dataset.price;  // 食材単価
    
    // 基本単位から入荷単位への逆変換（表示用）
    let displayStock = stockNow / conversionFactor;
    
    // 小数点以下が0の場合は整数として表示
    if (Number(displayStock) === 0) {
      displayStock = 0;
    } 
    else if (Number(displayStock) % 1 === 0) {
      displayStock = parseInt(displayStock);
    }
    
    // 小数点以下が0の場合は整数として表示
    if (Number(stockNow) === 0) {
      stockNow = 0;
    } 
    else if (Number(stockNow) % 1 === 0) {
      stockNow = parseInt(stockNow);
    }
    
    // 食材の標準数量も整数化
    if (Number(quantity) % 1 === 0) {
      quantity = parseInt(quantity);
    }
    
    // 画面にデータを反映（入荷単位で表示）
    document.getElementById('current-stock').textContent = displayStock ?? '取得失敗';
    document.getElementById('standard-quantity').textContent = quantity ?? '取得失敗';
    document.getElementById('standard-quantity-unit').textContent = quantityUnit ?? '';  // ヘッダー側を更新
    document.getElementById('standard-quantity-unit-label').textContent = quantityUnit ?? '';  // ラベル側を更新
    
    // 1ロット当たりの価格を表示
    document.getElementById('lot-price').textContent = price ?? '取得失敗';
    
    // 入荷フォームのデフォルト値を1に設定（1ロット=食材の標準数量）
    document.getElementById('arrival-quantity').value = 1;
    
    // フォームの送信先を設定
    document.getElementById('arrival-form').action = `/arrival/${stockId}`;
    
    // フォーム容器を表示
    document.getElementById('arrival-form-container').style.display = 'block';
  }
}

// defaultOpenクリック（edit.erbで使用、arrival.erbでは不要なため条件付き）
if (document.getElementById("defaultOpen")) {
  document.getElementById("defaultOpen").click();
}

// 在庫一覧を更新する関数
function updateStockList() {
  fetch('/stocks')
    .then(response => response.json())
    .then(stocks => {
      const stockListContainer = document.querySelector('.arrivalcontent');
      
      // 既存の在庫アイテムを全て取得
      const stockItems = stockListContainer.querySelectorAll('.stock-item');
      
      // 各在庫アイテムを更新
      stocks.forEach(stock => {
        const stockItem = Array.from(stockItems).find(item => {
          const strongText = item.querySelector('strong').textContent;
          return strongText === stock.ingredient_name + ':';
        });
        
        if (stockItem) {
          const span = stockItem.querySelector('span');
          span.textContent = `${stock.display_stock} [${stock.unit}]`;
        }
      });
      
      // セレクトボックスのdata属性も更新
      const selectElement = document.getElementById('stock-select');
      stocks.forEach(stock => {
        const option = Array.from(selectElement.options).find(opt => 
          opt.value === stock.id.toString()
        );
        
        if (option) {
          option.dataset.stockNow = stock.current_stock;
        }
      });
      
      // 現在選択中のアイテムの在庫表示を更新
      const selectedOption = selectElement.options[selectElement.selectedIndex];
      if (selectedOption && selectedOption.value !== '') {
        const stockNow = parseFloat(selectedOption.dataset.stockNow);
        const conversionFactor = parseInt(selectedOption.dataset.conversionFactor);
        let displayStock = stockNow / conversionFactor;
        
        if (Number(displayStock) % 1 === 0) {
          displayStock = parseInt(displayStock);
        }
        
        document.getElementById('current-stock').textContent = displayStock;
      }
    })
    .catch(error => {
      console.error('在庫リスト更新エラー:', error);
    });
}

document.addEventListener('submit', function(e) {
  // HTMLのフォームに「ajax-form」、「edit-form」、または「production-form」というクラスがついている場合だけ作動する
  if (e.target.classList.contains('ajax-form') || 
      e.target.classList.contains('edit-form') || 
      e.target.classList.contains('production-form')) {
    e.preventDefault(); // 画面が切り替わるのを防ぐ

    const form = e.target;
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries()); // フォームの入力データを取得

    // サーバーにデータを送信 (Ajax)
    fetch(form.action, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(data)
    })
    .then(response => response.json()) // サーバーからの返事をJSONとして受け取る
    .then(result => {
      if (result.status === 'success') {
        // 成功時の処理
        if (form.classList.contains('production-form')) {
          // 生産フォームの場合はアラート表示
          alert(result.message || '生産しました！');
          // ページをリロードして在庫と生産可能個数を更新
          location.reload();
        } else if (form.id === 'arrival-form') {
          // 入荷フォームの場合はアラート表示と在庫リスト更新
          alert(result.message || '入荷しました！');
          updateStockList();
        } else {
          // それ以外はコンソールにログのみ出力
          console.log(result.message || '保存しました！');
        }
      } else {
        // エラーメッセージを改行対応で表示
        const errorMessage = (result.message || 'エラーが発生しました').replace(/\\n/g, '\n');
        alert(errorMessage);
      }
    })
    .catch(error => {
      console.error('Error:', error);
      alert('通信エラーです');
    });
  }
});

// 保存ボタンクリック時に該当タブ内の全フォームを一括送信
document.addEventListener('DOMContentLoaded', function() {
  // tab1の保存ボタン
  const saveTab1Btn = document.getElementById('save-tab1');
  if (saveTab1Btn) {
    saveTab1Btn.addEventListener('click', function() {
      const tab1 = document.getElementById('tab1');
      const forms = tab1.querySelectorAll('.edit-form');
      let successCount = 0;
      let errorCount = 0;
      const totalForms = forms.length;
      
      forms.forEach(form => {
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        
        fetch(form.action, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(data)
        })
        .then(response => response.json())
        .then(result => {
          if (result.status === 'success') {
            successCount++;
          } else {
            errorCount++;
          }
          
          // 全フォームの処理が完了したらメッセージを表示
          if (successCount + errorCount === totalForms) {
            if (errorCount === 0) {
              alert('全ての変更を保存しました！');
            } else {
              alert(`保存完了: ${successCount}件成功、${errorCount}件失敗`);
            }
          }
        })
        .catch(error => {
          console.error('Error:', error);
          errorCount++;
          
          if (successCount + errorCount === totalForms) {
            alert(`保存完了: ${successCount}件成功、${errorCount}件失敗`);
          }
        });
      });
    });
  }
  
  // tab2の保存ボタン
  const saveTab2Btn = document.getElementById('save-tab2');
  if (saveTab2Btn) {
    saveTab2Btn.addEventListener('click', function() {
      const tab2 = document.getElementById('tab2');
      const forms = tab2.querySelectorAll('.edit-form');
      let successCount = 0;
      let errorCount = 0;
      const totalForms = forms.length;
      
      forms.forEach(form => {
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        
        fetch(form.action, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(data)
        })
        .then(response => response.json())
        .then(result => {
          if (result.status === 'success') {
            successCount++;
          } else {
            errorCount++;
          }
          
          // 全フォームの処理が完了したらメッセージを表示
          if (successCount + errorCount === totalForms) {
            if (errorCount === 0) {
              alert('全ての変更を保存しました！');
            } else {
              alert(`保存完了: ${successCount}件成功、${errorCount}件失敗`);
            }
          }
        })
        .catch(error => {
          console.error('Error:', error);
          errorCount++;
          
          if (successCount + errorCount === totalForms) {
            alert(`保存完了: ${successCount}件成功、${errorCount}件失敗`);
          }
        });
      });
    });
  }
  
  // 生産数量入力時の利益計算
  const productionInputs = document.querySelectorAll('.production-quantity-input');
  productionInputs.forEach(input => {
    input.addEventListener('input', function() {
      const productId = this.dataset.productId;
      const form = this.closest('.production-form');
      const quantity = parseInt(this.value) || 1;
      
      // フォームからデータ属性を取得
      const batchProfit = parseFloat(form.dataset.batchProfit);
      const batchRevenue = parseFloat(form.dataset.batchRevenue);
      const batchCost = parseFloat(form.dataset.batchCost);
      const manufacNum = parseInt(form.dataset.manufacNum);
      
      // 計算
      const totalProfit = batchProfit * quantity;
      const totalRevenue = batchRevenue * quantity;
      const totalCost = batchCost * quantity;
      const totalItems = manufacNum * quantity;
      
      // 表示を更新
      const profitDisplay = document.getElementById(`production-profit-${productId}`);
      if (profitDisplay) {
        const profitAmount = profitDisplay.querySelector('.profit-amount');
        const revenueAmount = profitDisplay.querySelector('.revenue-amount');
        const costAmount = profitDisplay.querySelector('.cost-amount');
        
        profitAmount.textContent = totalProfit.toFixed(2);
        revenueAmount.textContent = totalRevenue.toFixed(0);
        costAmount.textContent = totalCost.toFixed(2);
        
        // 生産個数も表示
        const profitDetails = profitDisplay.querySelector('.profit-details');
        profitDetails.innerHTML = `（${totalItems}個分 - 売上: <span class="revenue-amount">${totalRevenue.toFixed(0)}</span>円 - コスト: <span class="cost-amount">${totalCost.toFixed(2)}</span>円）`;
      }
    });
  });
});