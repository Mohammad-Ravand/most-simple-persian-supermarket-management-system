<?php
declare(strict_types=1);
require __DIR__ . '/config.php';

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$path = trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
$path = preg_replace('#^api/?#', '', $path);
$parts = $path === '' ? [] : explode('/', $path);
$resource = $parts[0] ?? '';
$id = isset($parts[1]) ? (int)$parts[1] : 0;
$input = json_input();

function all_rows(PDO $pdo, string $sql, array $params = []): array {
    $s = $pdo->prepare($sql); $s->execute($params); return $s->fetchAll();
}
function one_row(PDO $pdo, string $sql, array $params = []): ?array {
    $s = $pdo->prepare($sql); $s->execute($params); $r = $s->fetch(); return $r ?: null;
}
function invoice_balance(PDO $pdo, int $invoiceId): array {
    $inv = one_row($pdo, 'SELECT total FROM invoices WHERE id=?', [$invoiceId]);
    if (!$inv) return ['paid'=>0,'remaining'=>0];
    $paid = (int)(one_row($pdo, 'SELECT COALESCE(SUM(amount),0) AS v FROM payments WHERE invoice_id=?', [$invoiceId])['v'] ?? 0);
    return ['paid'=>$paid, 'remaining'=>max(0, (int)$inv['total']-$paid)];
}
try {
    if ($method === 'GET' && $resource === '') {
        respond(['ok'=>true,'app'=>'Market Manager API']);
    }

    if ($method === 'GET' && $resource === 'dashboard') {
        $products = (int)$pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
        $stock = (int)$pdo->query('SELECT COALESCE(SUM(quantity_remaining),0) FROM batches')->fetchColumn();
        $debt = (int)$pdo->query('SELECT COALESCE(SUM(i.total),0)-COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id=i.id),0) FROM invoices i')->fetchColumn();
        $low = all_rows($pdo, "SELECT p.id,p.name,p.brand,p.min_stock,COALESCE(SUM(b.quantity_remaining),0) stock FROM products p LEFT JOIN batches b ON b.product_id=p.id GROUP BY p.id HAVING stock<=p.min_stock ORDER BY stock ASC LIMIT 8");
        $soon = all_rows($pdo, "SELECT b.id,p.name,p.brand,b.quantity_remaining,b.expiry_date,s.name supplier FROM batches b JOIN products p ON p.id=b.product_id JOIN suppliers s ON s.id=b.supplier_id WHERE b.quantity_remaining>0 AND b.expiry_date<>'' AND b.expiry_date<=date('now','+60 day') ORDER BY b.expiry_date LIMIT 8");
        $recent = all_rows($pdo, "SELECT i.*,s.name supplier FROM invoices i JOIN suppliers s ON s.id=i.supplier_id ORDER BY i.id DESC LIMIT 6");
        respond(['products'=>$products,'stock'=>$stock,'debt'=>max(0,$debt),'low_stock'=>$low,'expiring'=>$soon,'recent_invoices'=>$recent]);
    }

    if ($method === 'GET' && $resource === 'suppliers') {
        $q = trim($_GET['q'] ?? '');
        $rows = all_rows($pdo, "SELECT s.*,
          COALESCE((SELECT SUM(i.total) FROM invoices i WHERE i.supplier_id=s.id),0) purchases,
          COALESCE((SELECT SUM(p.amount) FROM payments p JOIN invoices i ON i.id=p.invoice_id WHERE i.supplier_id=s.id),0) paid
          FROM suppliers s WHERE s.name LIKE ? OR s.business_name LIKE ? OR s.mobile LIKE ? ORDER BY s.name", ["%$q%","%$q%","%$q%"]);
        foreach ($rows as &$r) $r['debt'] = max(0,(int)$r['purchases']-(int)$r['paid']);
        respond($rows);
    }
    if ($method === 'POST' && $resource === 'suppliers') {
        $s=$pdo->prepare('INSERT INTO suppliers(name,business_name,mobile,phone,notes) VALUES(?,?,?,?,?)');
        $s->execute([trim($input['name']??''),$input['business_name']??'',$input['mobile']??'',$input['phone']??'',$input['notes']??'']);
        respond(['id'=>(int)$pdo->lastInsertId()],201);
    }

    if ($method === 'GET' && $resource === 'products' && !$id) {
        $q=trim($_GET['q']??'');
        $rows=all_rows($pdo,"SELECT p.*,COALESCE(SUM(b.quantity_remaining),0) stock,
          COALESCE((SELECT b2.buy_price FROM batches b2 WHERE b2.product_id=p.id ORDER BY b2.id DESC LIMIT 1),0) buy_price
          FROM products p LEFT JOIN batches b ON b.product_id=p.id
          WHERE p.name LIKE ? OR p.brand LIKE ? OR p.barcode LIKE ?
          GROUP BY p.id ORDER BY p.name",["%$q%","%$q%","%$q%"]);
        respond($rows);
    }
    if ($method === 'POST' && $resource === 'products') {
        if (trim($input['name']??'')==='') respond(['error'=>'نام محصول الزامی است'],422);
        $s=$pdo->prepare('INSERT INTO products(name,brand,barcode,category,unit,selling_price,min_stock) VALUES(?,?,?,?,?,?,?)');
        $s->execute([$input['name'],$input['brand']??'',$input['barcode']??'',$input['category']??'',$input['unit']??'عدد',money_int($input['selling_price']??0),(int)($input['min_stock']??0)]);
        respond(['id'=>(int)$pdo->lastInsertId()],201);
    }
    if ($method === 'GET' && $resource === 'products' && $id) {
        $p=one_row($pdo,'SELECT * FROM products WHERE id=?',[$id]);
        if (!$p) respond(['error'=>'محصول پیدا نشد'],404);
        $p['batches']=all_rows($pdo,"SELECT b.*,s.name supplier,i.invoice_no FROM batches b JOIN suppliers s ON s.id=b.supplier_id JOIN invoices i ON i.id=b.invoice_id WHERE b.product_id=? ORDER BY b.id DESC",[$id]);
        $p['history']=all_rows($pdo,"SELECT ii.*,i.invoice_no,i.invoice_date,s.name supplier FROM invoice_items ii JOIN invoices i ON i.id=ii.invoice_id JOIN suppliers s ON s.id=i.supplier_id WHERE ii.product_id=? ORDER BY i.id DESC",[$id]);
        respond($p);
    }

    if ($method === 'GET' && $resource === 'invoices' && !$id) {
        $q=trim($_GET['q']??'');
        $rows=all_rows($pdo,"SELECT i.*,s.name supplier,COALESCE((SELECT SUM(amount) FROM payments WHERE invoice_id=i.id),0) paid FROM invoices i JOIN suppliers s ON s.id=i.supplier_id WHERE i.invoice_no LIKE ? OR s.name LIKE ? ORDER BY i.id DESC",["%$q%","%$q%"]);
        foreach($rows as &$r)$r['remaining']=max(0,(int)$r['total']-(int)$r['paid']);
        respond($rows);
    }
    if ($method === 'POST' && $resource === 'invoices') {
        $items=$input['items']??[];
        if (empty($items) || empty($input['supplier_id'])) respond(['error'=>'تأمین‌کننده و حداقل یک محصول لازم است'],422);
        $pdo->beginTransaction();
        try {
            $total=0;
            foreach($items as $it) $total+=(int)$it['quantity']*money_int($it['buy_price']);
            $no='INV-'.date('ymd').'-'.str_pad((string)random_int(1,9999),4,'0',STR_PAD_LEFT);
            $s=$pdo->prepare('INSERT INTO invoices(invoice_no,supplier_id,invoice_date,total,notes) VALUES(?,?,?,?,?)');
            $s->execute([$no,(int)$input['supplier_id'],$input['invoice_date']??today(),$total,$input['notes']??'']);
            $invoiceId=(int)$pdo->lastInsertId();
            foreach($items as $it){
                $productId=(int)($it['product_id']??0);
                if(!$productId && !empty($it['new_name'])){
                    $p=$pdo->prepare('INSERT INTO products(name,brand,selling_price) VALUES(?,?,?)');
                    $p->execute([$it['new_name'],$it['brand']??'',money_int($it['sell_price']??0)]);
                    $productId=(int)$pdo->lastInsertId();
                }
                if(!$productId) throw new RuntimeException('محصول نامعتبر است');
                $qty=max(1,(int)$it['quantity']); $buy=money_int($it['buy_price']); $sell=money_int($it['sell_price']??0);
                $p=$pdo->prepare('UPDATE products SET selling_price=? WHERE id=?'); $p->execute([$sell,$productId]);
                $s=$pdo->prepare('INSERT INTO invoice_items(invoice_id,product_id,quantity,buy_price,sell_price,expiry_date) VALUES(?,?,?,?,?,?)');
                $s->execute([$invoiceId,$productId,$qty,$buy,$sell,$it['expiry_date']??'']);
                $itemId=(int)$pdo->lastInsertId();
                $s=$pdo->prepare('INSERT INTO batches(product_id,supplier_id,invoice_id,invoice_item_id,quantity_received,quantity_remaining,buy_price,expiry_date) VALUES(?,?,?,?,?,?,?,?)');
                $s->execute([$productId,(int)$input['supplier_id'],$invoiceId,$itemId,$qty,$qty,$buy,$it['expiry_date']??'']);
                $batchId=(int)$pdo->lastInsertId();
                $s=$pdo->prepare("INSERT INTO inventory_movements(product_id,batch_id,movement_type,quantity,reference) VALUES(?,?,?,?,?)");
                $s->execute([$productId,$batchId,'purchase',$qty,$no]);
            }
            $initial=money_int($input['initial_payment']??0);
            if($initial>0){ if($initial>$total) throw new RuntimeException('پرداخت اولیه از مبلغ فاکتور بیشتر است'); $s=$pdo->prepare('INSERT INTO payments(invoice_id,amount,paid_at,note) VALUES(?,?,?,?)'); $s->execute([$invoiceId,$initial,$input['invoice_date']??today(),'پرداخت اولیه']); }
            $pdo->commit(); respond(['id'=>$invoiceId,'invoice_no'=>$no,'total'=>$total],201);
        } catch(Throwable $e){$pdo->rollBack();throw $e;}
    }
    if ($method === 'GET' && $resource === 'invoices' && $id) {
        $inv=one_row($pdo,"SELECT i.*,s.name supplier,s.mobile,s.phone FROM invoices i JOIN suppliers s ON s.id=i.supplier_id WHERE i.id=?",[$id]);
        if(!$inv)respond(['error'=>'فاکتور پیدا نشد'],404);
        $inv['items']=all_rows($pdo,"SELECT ii.*,p.name,p.brand,p.unit FROM invoice_items ii JOIN products p ON p.id=ii.product_id WHERE ii.invoice_id=?",[$id]);
        $inv['payments']=all_rows($pdo,'SELECT * FROM payments WHERE invoice_id=? ORDER BY id DESC',[$id]);
        $inv['balance']=invoice_balance($pdo,$id);
        respond($inv);
    }
    if ($method === 'POST' && $resource === 'payments') {
        $invoiceId=(int)($input['invoice_id']??0); $amount=money_int($input['amount']??0);
        $bal=invoice_balance($pdo,$invoiceId);
        if($amount<=0 || $amount>$bal['remaining'])respond(['error'=>'مبلغ پرداخت نامعتبر است یا بیشتر از مانده فاکتور است'],422);
        $s=$pdo->prepare('INSERT INTO payments(invoice_id,amount,paid_at,note) VALUES(?,?,?,?)');
        $s->execute([$invoiceId,$amount,$input['paid_at']??today(),$input['note']??'']);
        respond(['ok'=>true]);
    }

    if ($method === 'GET' && $resource === 'drafts') {
        respond(all_rows($pdo,"SELECT d.*,s.name supplier FROM draft_orders d LEFT JOIN suppliers s ON s.id=d.supplier_id ORDER BY d.id DESC"));
    }
    if ($method === 'POST' && $resource === 'drafts') {
        $pdo->beginTransaction();
        $no='DRF-'.date('ymd').'-'.random_int(100,999);
        $s=$pdo->prepare('INSERT INTO draft_orders(order_no,person_name,mobile,supplier_id,order_date,status,notes) VALUES(?,?,?,?,?,?,?)');
        $s->execute([$no,$input['person_name']??'',$input['mobile']??'',!empty($input['supplier_id'])?(int)$input['supplier_id']:null,$input['order_date']??today(),$input['status']??'pending',$input['notes']??'']);
        $oid=(int)$pdo->lastInsertId();
        $s=$pdo->prepare('INSERT INTO draft_order_items(order_id,product_name,quantity,proposed_price) VALUES(?,?,?,?)');
        foreach(($input['items']??[]) as $it)$s->execute([$oid,$it['product_name']??'',$it['quantity']??1,money_int($it['proposed_price']??0)]);
        $pdo->commit(); respond(['id'=>$oid,'order_no'=>$no],201);
    }
    if ($method === 'GET' && $resource === 'drafts' && $id) {
        $d=one_row($pdo,'SELECT * FROM draft_orders WHERE id=?',[$id]);
        if(!$d)respond(['error'=>'سفارش پیدا نشد'],404);
        $d['items']=all_rows($pdo,'SELECT * FROM draft_order_items WHERE order_id=?',[$id]); respond($d);
    }

    if ($method === 'GET' && $resource === 'returns') {
        respond(all_rows($pdo,"SELECT r.*,p.name product,s.name supplier FROM returns r JOIN products p ON p.id=r.product_id JOIN suppliers s ON s.id=r.supplier_id ORDER BY r.id DESC"));
    }
    if ($method === 'POST' && $resource === 'returns') {
        $qty=max(1,(int)($input['quantity']??0)); $batchId=(int)($input['batch_id']??0);
        $pdo->beginTransaction();
        try {
            $b=one_row($pdo,'SELECT * FROM batches WHERE id=?',[$batchId]);
            if(!$b || $qty>(int)$b['quantity_remaining'])throw new RuntimeException('موجودی این سری برای مرجوعی کافی نیست');
            $no='RET-'.date('ymd').'-'.random_int(100,999); $amount=$qty*(int)$b['buy_price'];
            $s=$pdo->prepare('INSERT INTO returns(return_no,supplier_id,batch_id,product_id,quantity,amount,return_date,reason,status) VALUES(?,?,?,?,?,?,?,?,?)');
            $s->execute([$no,$b['supplier_id'],$batchId,$b['product_id'],$qty,$amount,$input['return_date']??today(),$input['reason']??'','sent']);
            $pdo->prepare('UPDATE batches SET quantity_remaining=quantity_remaining-? WHERE id=?')->execute([$qty,$batchId]);
            $pdo->prepare("INSERT INTO inventory_movements(product_id,batch_id,movement_type,quantity,reference,note) VALUES(?,?,?,?,?,?)")->execute([$b['product_id'],$batchId,'return',-$qty,$no,$input['reason']??'']);
            $pdo->commit(); respond(['return_no'=>$no,'amount'=>$amount],201);
        }catch(Throwable $e){$pdo->rollBack();throw $e;}
    }

    if ($method === 'GET' && $resource === 'expiring') {
        $range=max(1,min(365,(int)($_GET['days']??60)));
        respond(all_rows($pdo,"SELECT b.id batch_id,b.product_id,b.supplier_id,b.invoice_id,b.quantity_remaining,b.buy_price,b.expiry_date,p.name,p.brand,s.name supplier,i.invoice_no,CAST(julianday(b.expiry_date)-julianday('now') AS INTEGER) days_left FROM batches b JOIN products p ON p.id=b.product_id JOIN suppliers s ON s.id=b.supplier_id JOIN invoices i ON i.id=b.invoice_id WHERE b.quantity_remaining>0 AND b.expiry_date<>'' AND b.expiry_date<=date('now', ?) ORDER BY b.expiry_date",['+'.$range.' day']));
    }
    if ($method === 'GET' && $resource === 'batches') {
        respond(all_rows($pdo,"SELECT b.*,p.name,p.brand,s.name supplier,i.invoice_no FROM batches b JOIN products p ON p.id=b.product_id JOIN suppliers s ON s.id=b.supplier_id JOIN invoices i ON i.id=b.invoice_id WHERE b.quantity_remaining>0 ORDER BY b.id DESC"));
    }

    respond(['error'=>'مسیر پیدا نشد'],404);
} catch(Throwable $e) {
    if($pdo->inTransaction())$pdo->rollBack();
    respond(['error'=>$e->getMessage()],500);
}
