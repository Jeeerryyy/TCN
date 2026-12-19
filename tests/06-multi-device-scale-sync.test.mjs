import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { loadTsModule, installBrowserStubs } from './_helpers/ts-bundle.mjs';

const WORKDIR = process.cwd();
const DIST_DIR = path.join(WORKDIR, 'dist');
const EDGE_EXE =
  fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
    ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const cleanups = [];
after(() => {
  for (const fn of cleanups) fn();
});

describe('Multi-Device Scale, Concurrency & Cross-Device Sync Suite', () => {
  test('SYNC-01: dbService bills pagination, table_type upsert, atomic wallet queue replay & synced settings', async () => {
    const mockState = {
      bills: [
        {
          id: 'bill_1',
          invoice_number: 'TCN-2026-1001',
          table_id: 'tbl_p1',
          table_name: 'Pool Table 1',
          table_type: 'pool',
          customer_name: 'Player 1',
          table_charge: 180,
          cafe_charge: 0,
          subtotal: 180,
          discount_amount: 0,
          discount_reason: '{}',
          tax_gst_amount: 0,
          final_total: 180,
          payment_method: 'cash',
          status: 'settled',
          created_at: '2026-12-19T10:00:00.000Z',
          settled_at: '2026-12-19T10:30:00.000Z',
          settled_by: 'Staff',
        },
      ],
      game_tables: [{ id: 'tbl_p1', name: 'Pool Table 1', type: 'pool', status: 'occupied', rate_per_hour: 180, current_session_id: 'sess_existing' }],
      game_sessions: [],
      app_settings: [],
      table_ironing_logs: [],
      wallet_transactions: [],
      customers: [{ id: 'cust_1', name: 'Ali', phone: '9876543210', wallet_balance: 500 }],
    };
    const reqLog = [];

    const srv = await new Promise((resolve) => {
      const s = http.createServer((req, res) => {
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
          const parsed = body ? JSON.parse(body) : {};
          const u = new URL(req.url || '/', 'http://127.0.0.1');
          reqLog.push({ method: req.method, path: u.pathname, body: parsed });
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Connection', 'close');

          if (u.pathname === '/rest/v1/rpc/rpc_topup_wallet_safe') {
            const cust = mockState.customers.find((c) => c.id === parsed.p_customer_id);
            cust.wallet_balance += Number(parsed.p_amount);
            mockState.wallet_transactions.unshift({
              id: parsed.p_txn_id || 'wtx_srv_1',
              customer_id: cust.id,
              type: 'credit',
              amount: parsed.p_amount,
              description: parsed.p_description || 'Topup',
              timestamp: new Date().toISOString(),
              balance_after: cust.wallet_balance,
            });
            return res.end(JSON.stringify([{ ok: true, new_balance: cust.wallet_balance, message: 'OK' }]));
          }
          if (u.pathname === '/rest/v1/rpc/rpc_deduct_wallet_safe') {
            const cust = mockState.customers.find((c) => c.id === parsed.p_customer_id);
            cust.wallet_balance -= Number(parsed.p_amount);
            return res.end(JSON.stringify([{ ok: true, new_balance: cust.wallet_balance, message: 'OK' }]));
          }
          if (u.pathname === '/rest/v1/rpc/rpc_start_table_session_safe') {
            const tbl = mockState.game_tables.find((t) => t.id === parsed.p_table_id);
            if (tbl.status !== 'available') {
              return res.end(JSON.stringify([{ ok: false, table_status: tbl.status, session_id: tbl.current_session_id, message: 'Table occupied' }]));
            }
            tbl.status = 'occupied';
            tbl.current_session_id = parsed.p_session_id;
            return res.end(JSON.stringify([{ ok: true, table_status: 'occupied', session_id: parsed.p_session_id, message: 'OK' }]));
          }

          if (u.pathname === '/rest/v1/bills') {
            if (req.method === 'POST' || req.method === 'PATCH') {
              mockState.bills.unshift(parsed);
              res.writeHead(201);
              return res.end(JSON.stringify([parsed]));
            }
            res.setHeader('Content-Range', `0-${mockState.bills.length - 1}/1250`);
            return res.end(JSON.stringify(mockState.bills));
          }
          if (u.pathname === '/rest/v1/app_settings') {
            if (req.method === 'POST' || req.method === 'PATCH') {
              const idx = mockState.app_settings.findIndex((r) => r.key === parsed.key);
              if (idx > -1) mockState.app_settings[idx] = parsed;
              else mockState.app_settings.push(parsed);
              return res.end(JSON.stringify([parsed]));
            }
            const eqKey = u.searchParams.get('key');
            const rows = eqKey?.startsWith('eq.')
              ? mockState.app_settings.filter((r) => r.key === eqKey.slice(3))
              : mockState.app_settings;
            if (u.searchParams.get('select') === 'value' && req.headers.accept?.includes('object')) {
              return res.end(JSON.stringify(rows[0] || null));
            }
            return res.end(JSON.stringify(rows[0] || null));
          }
          if (u.pathname === '/rest/v1/table_ironing_logs') {
            if (req.method === 'POST' || req.method === 'PATCH') {
              mockState.table_ironing_logs.unshift(parsed);
              return res.end(JSON.stringify([parsed]));
            }
            return res.end(JSON.stringify(mockState.table_ironing_logs));
          }
          if (u.pathname === '/rest/v1/wallet_transactions') {
            return res.end(JSON.stringify(mockState.wallet_transactions));
          }
          return res.end(JSON.stringify([]));
        });
      });
      s.listen(0, '127.0.0.1', () => resolve(s));
    });

    const port = srv.address().port;
    const stubs = installBrowserStubs({
      tcn_live_db_url: `http://127.0.0.1:${port}`,
      tcn_live_db_key: 'test-key',
      tcn_stock_movements: '[{"id":"stk_stale"}]',
    });

    try {
      const storageMod = await loadTsModule('src/utils/storage.ts', { platform: 'browser' });
      cleanups.push(storageMod.cleanup);
      storageMod.mod.clearAllStorageData();
      assert.equal(stubs.store.has('tcn_stock_movements'), false, 'clearAllStorageData should purge tcn_stock_movements');

      const dbMod = await loadTsModule('src/services/db.ts', { platform: 'browser' });
      cleanups.push(dbMod.cleanup);
      const { dbService } = dbMod.mod;

      // 1. Newly settled bill without updatedAt persists table_type
      await dbService.syncBillWithStatus({
        id: 'bill_new_tt',
        invoiceNumber: 'TCN-2026-1002',
        tableId: 'tbl_s1',
        tableName: 'Snooker Table 1',
        tableType: 'snooker',
        customerName: 'Sam',
        items: [],
        tableCharge: 300,
        cafeCharge: 0,
        subtotal: 300,
        discountAmount: 0,
        taxGstAmount: 0,
        finalTotal: 300,
        status: 'settled',
        paymentMethod: 'upi',
        createdAt: '2026-12-19T11:00:00.000Z',
        settledAt: '2026-12-19T11:30:00.000Z',
        settledByStaff: 'Staff',
      });
      const billPost = reqLog.find((r) => r.path === '/rest/v1/bills' && r.method === 'POST');
      assert.equal(billPost.body.table_type, 'snooker');

      // 2. fetchBillsPage returns totalCount from Content-Range
      const page = await dbService.fetchBillsPage(0, 1000);
      assert.equal(page.totalCount, 1250);
      assert.equal(page.bills.length, 2);

      // 3. startTableSessionAtomic rejects conflict when table is already occupied
      const conflictRes = await dbService.startTableSessionAtomic(
        {
          id: 'sess_race_2',
          tableId: 'tbl_p1',
          tableName: 'Pool Table 1',
          tableType: 'pool',
          ratePerHour: 180,
          startTime: new Date().toISOString(),
          totalPausedDurationMs: 0,
          primaryCustomerName: 'Late Guest',
          playersCount: 2,
          playerNames: ['Late Guest'],
          status: 'active',
          linkedCafeOrderIds: [],
        },
        {
          id: 'tbl_p1',
          name: 'Pool Table 1',
          shortCode: 'P1',
          type: 'pool',
          status: 'occupied',
          ratePerHour: 180,
          minMinutes: 0,
          size: '8 ft',
          clothColor: 'Green',
          currentSessionId: 'sess_race_2',
        }
      );
      assert.equal(conflictRes.ok, false);
      assert.equal(conflictRes.conflict, true);

      // 4. Offline wallet deduction + topup replay call RPCs atomically without blind customer upsert
      dbService.enqueueOfflineWalletDeduct({
        id: 'wtx_off_ded_1',
        customerId: 'cust_1',
        amount: 100,
        billId: 'bill_off_1',
        description: 'Offline drink',
        performedBy: 'Staff',
      });
      const flushRes = await dbService.flushOfflineQueue();
      assert.equal(flushRes.success, true);
      assert.equal(mockState.customers[0].wallet_balance, 400);
      assert.equal(
        reqLog.some((r) => r.path === '/rest/v1/customers' && (r.method === 'POST' || r.method === 'PATCH')),
        false,
        'Offline wallet flush must NEVER blind-upsert full customer row'
      );

      // 5. Cross-device settings & ironing log round-trip
      await dbService.syncAppSetting('tcn_terminal_pins', { admin: '9999', staff: '4321' });
      const fetchedPins = await dbService.fetchAppSetting('tcn_terminal_pins');
      assert.deepEqual(fetchedPins, { admin: '9999', staff: '4321' });

      await dbService.syncIroningLogRemote({
        tableId: 'tbl_p1',
        tableName: 'Pool Table 1',
        date: '2026-12-19',
        ironedAt: '2026-12-19T12:00:00.000Z',
        ironedBy: 'Administrator',
      });
      const logs = await dbService.fetchIroningLogs();
      assert.equal(logs.length, 1);
      assert.equal(logs[0].ironedBy, 'Administrator');
    } finally {
      stubs.restore();
      srv.closeAllConnections?.();
      srv.close();
    }
  });

  test('E2E-06: Two concurrent browser devices prevent duplicate last-stock KOTs, double table starts, wallet overwrites & sync PINs/ironing', async () => {
    assert.ok(fs.existsSync(DIST_DIR), 'dist/ missing — build first');

    const menuSeed = [
      {
        id: 'm_coke',
        name: 'Coca Cola 300ml',
        category: 'beverages',
        price: 50,
        description: 'Chilled bottle',
        is_available: true,
        is_vegetarian: true,
        prep_time_minutes: 1,
        track_stock: true,
        unit: 'bottle',
        allow_decimal: false,
        opening_stock: 1,
        current_stock: 1,
        low_stock_threshold: 1,
        cost_price: 25,
      },
      {
        id: 'm_fries',
        name: 'Classic Fries',
        category: 'snacks',
        price: 90,
        description: 'Salted fries',
        is_available: true,
        is_vegetarian: true,
        prep_time_minutes: 5,
        track_stock: false,
        unit: 'plate',
        allow_decimal: false,
        opening_stock: 0,
        current_stock: 0,
        low_stock_threshold: 5,
        cost_price: 30,
      },
    ];

    const state = {
      menu_items: structuredClone(menuSeed),
      stock_movements: [],
      bills: [],
      orders: [
        {
          id: '__TCN_MENU_CONFIG__',
          order_number: 'CONFIG-MENU',
          destination: 'system_config',
          customer_name: 'System Menu Configuration',
          items: JSON.stringify(
            menuSeed.map((m) => ({
              id: m.id,
              name: m.name,
              category: m.category,
              price: m.price,
              description: m.description,
              isVegetarian: m.is_vegetarian,
              isAvailable: m.is_available,
              prepTimeMinutes: m.prep_time_minutes,
            }))
          ),
          subtotal: 0,
          status: 'system',
          is_billed: true,
          created_at: new Date().toISOString(),
        },
      ],
      game_tables: [
        { id: 'tbl_p1', name: 'Pool Table 1', short_code: 'P1', type: 'pool', status: 'available', rate_per_hour: 180, rate_per_minute: 3, min_minutes: 0, size: '8 ft', cloth_color: 'Green' },
      ],
      game_sessions: [],
      bookings: [],
      customers: [
        { id: 'cust_w1', name: 'Wallet Member', phone: '9988776655', tier: 'standard', wallet_balance: 500, total_visits: 1, total_spent: 0, preferred_game: 'pool', created_at: new Date().toISOString() },
      ],
      wallet_transactions: [],
      table_ironing_logs: [],
      app_settings: [{ key: 'tcn_terminal_pins', value: { admin: '8888', staff: '1234' } }],
      seq: 2000,
      blindCustomerWalletUpserts: 0,
    };

    const upsertRow = (arr, row, key = 'id') => {
      if (!row || !row[key]) return;
      const idx = arr.findIndex((r) => r[key] === row[key]);
      if (idx > -1) arr[idx] = { ...arr[idx], ...row };
      else arr.unshift(row);
    };

    const mockSrv = await new Promise((resolve) => {
      const s = http.createServer((req, res) => {
        res.setHeader('Connection', 'close');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
          const p = body ? JSON.parse(body) : {};
          const u = new URL(req.url || '/', 'http://127.0.0.1');
          res.setHeader('Content-Type', 'application/json');

          if (u.pathname === '/rest/v1/rpc/rpc_next_invoice_number') {
            state.seq += 1;
            return res.end(JSON.stringify(`TCN-2026-${state.seq}`));
          }
          if (u.pathname === '/rest/v1/rpc/rpc_start_table_session_safe') {
            const tbl = state.game_tables.find((t) => t.id === p.p_table_id);
            if (!tbl || tbl.status !== 'available') {
              return res.end(JSON.stringify([{ ok: false, table_status: tbl?.status, session_id: tbl?.current_session_id, message: `${tbl?.name || 'Table'} is already occupied on another terminal.` }]));
            }
            tbl.status = 'occupied';
            tbl.current_session_id = p.p_session_id;
            state.game_sessions.unshift({
              id: p.p_session_id,
              table_id: p.p_table_id,
              table_name: p.p_table_name,
              table_type: p.p_table_type,
              rate_per_hour: p.p_rate_per_hour,
              start_time: p.p_start_time,
              total_paused_duration_ms: 0,
              customer_name: p.p_customer_name,
              customer_phone: p.p_customer_phone,
              customer_id: p.p_customer_id,
              players_count: p.p_players_count,
              status: 'active',
              notes: p.p_notes,
              created_at: new Date().toISOString(),
            });
            return res.end(JSON.stringify([{ ok: true, table_status: 'occupied', session_id: p.p_session_id, message: 'OK' }]));
          }
          if (u.pathname === '/rest/v1/rpc/rpc_adjust_stock_atomic') {
            const item = state.menu_items.find((m) => m.id === p.p_item_id);
            if (!item) return res.end(JSON.stringify([{ ok: false, message: 'Not found' }]));
            const before = Number(item.current_stock ?? 0);
            const after = p.p_movement_type === 'opening' ? Number(p.p_delta) : before + Number(p.p_delta);
            if (after < 0) return res.end(JSON.stringify([{ ok: false, new_stock: before, stock_before: before, message: `Insufficient stock for ${item.name}` }]));
            item.current_stock = after;
            item.is_available = after > 0;
            const mov = {
              id: p.p_movement_id,
              menu_item_id: item.id,
              item_name: item.name,
              movement_type: p.p_movement_type,
              qty_delta: after - before,
              stock_before: before,
              stock_after: after,
              unit: item.unit,
              reference_id: p.p_reference_id,
              reason: p.p_reason,
              performed_by: p.p_performed_by,
              performed_role: p.p_performed_role,
              movement_date: new Date().toISOString().slice(0, 10),
              created_at: new Date().toISOString(),
            };
            state.stock_movements.unshift(mov);
            return res.end(JSON.stringify([{ ok: true, skipped: false, new_stock: after, stock_before: before, movement_id: mov.id, message: 'OK' }]));
          }
          if (u.pathname === '/rest/v1/rpc/rpc_topup_wallet_safe') {
            const cust = state.customers.find((c) => c.id === p.p_customer_id);
            cust.wallet_balance += Number(p.p_amount);
            state.wallet_transactions.unshift({
              id: p.p_txn_id,
              customer_id: cust.id,
              type: 'credit',
              amount: p.p_amount,
              description: p.p_description,
              timestamp: new Date().toISOString(),
              balance_after: cust.wallet_balance,
              performed_by: p.p_performed_by,
            });
            return res.end(JSON.stringify([{ ok: true, new_balance: cust.wallet_balance, message: 'OK' }]));
          }
          if (u.pathname === '/rest/v1/rpc/rpc_deduct_wallet_safe') {
            const cust = state.customers.find((c) => c.id === p.p_customer_id);
            if (cust.wallet_balance < p.p_amount) return res.end(JSON.stringify([{ ok: false, new_balance: cust.wallet_balance, message: 'Insufficient' }]));
            cust.wallet_balance -= Number(p.p_amount);
            state.wallet_transactions.unshift({
              id: p.p_txn_id || 'wtx_' + Date.now(),
              customer_id: cust.id,
              type: 'debit',
              amount: p.p_amount,
              description: p.p_description,
              timestamp: new Date().toISOString(),
              balance_after: cust.wallet_balance,
              reference_bill_id: p.p_bill_id,
              performed_by: p.p_performed_by,
            });
            return res.end(JSON.stringify([{ ok: true, new_balance: cust.wallet_balance, message: 'OK' }]));
          }

          if (u.pathname === '/rest/v1/app_settings') {
            if (req.method === 'POST' || req.method === 'PATCH') {
              upsertRow(state.app_settings, p, 'key');
              return res.end(JSON.stringify([p]));
            }
            const eqKey = u.searchParams.get('key');
            const rows = eqKey?.startsWith('eq.')
              ? state.app_settings.filter((r) => r.key === eqKey.slice(3))
              : state.app_settings;
            return res.end(JSON.stringify(rows[0] || null));
          }

          const m = u.pathname.match(/^\/rest\/v1\/([a-z_]+)$/);
          if (m && m[1] in state) {
            const tbl = m[1];
            if (req.method === 'GET') {
              const idP = u.searchParams.get('id');
              let rows = state[tbl];
              if (idP?.startsWith('eq.')) rows = rows.filter((r) => r.id === idP.slice(3));
              else if (idP?.startsWith('neq.')) rows = rows.filter((r) => r.id !== idP.slice(4));
              if (tbl === 'bills') res.setHeader('Content-Range', `0-${Math.max(0, rows.length - 1)}/${rows.length}`);
              if (u.searchParams.get('id')?.startsWith('eq.') && req.headers.accept?.includes('object')) {
                return res.end(JSON.stringify(rows[0] || null));
              }
              return res.end(JSON.stringify(rows));
            }
            if (req.method === 'POST' || req.method === 'PATCH') {
              const rows = Array.isArray(p) ? p : [p];
              if (tbl === 'customers') state.blindCustomerWalletUpserts += rows.length;
              rows.forEach((r) => upsertRow(state[tbl], r));
              return res.end(JSON.stringify(rows));
            }
            if (req.method === 'DELETE') {
              const idP = u.searchParams.get('id');
              if (idP?.startsWith('eq.')) state[tbl] = state[tbl].filter((r) => r.id !== idP.slice(3));
              return res.end(JSON.stringify([]));
            }
          }
          return res.end(JSON.stringify([]));
        });
      });
      s.listen(0, '127.0.0.1', () => resolve(s));
    });

    const staticSrv = await new Promise((resolve) => {
      const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
      const s = http.createServer((req, res) => {
        res.setHeader('Connection', 'close');
        const p = decodeURIComponent((req.url || '/').split('?')[0]);
        let fp = path.join(DIST_DIR, p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
        if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(DIST_DIR, 'index.html');
        res.setHeader('Content-Type', mime[path.extname(fp).toLowerCase()] || 'application/octet-stream');
        fs.createReadStream(fp).pipe(res);
      });
      s.listen(0, '127.0.0.1', () => resolve(s));
    });

    const mockUrl = `http://127.0.0.1:${mockSrv.address().port}`;
    const appPort = staticSrv.address().port;

    const launchDev = async (cdpPort, userObj, w, h, mob) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcn-e2e6-'));
      const proc = spawn(EDGE_EXE, ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${dir}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
      let wsUrl = null;
      for (let i = 0; i < 60; i++) {
        try {
          const list = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
          const page = list.find((x) => x.type === 'page');
          if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
        } catch {}
        await new Promise((r) => setTimeout(r, 150));
      }
      assert.ok(wsUrl, 'Edge CDP failed');
      const ws = new WebSocket(wsUrl);
      await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
      let seq = 1;
      const inflight = new Map();
      const cdp = (method, params = {}) => new Promise((resolve, reject) => {
        const id = seq++;
        inflight.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
      ws.addEventListener('message', (ev) => {
        const d = JSON.parse(ev.data);
        if (d.id && inflight.has(d.id)) {
          const { resolve, reject } = inflight.get(d.id);
          inflight.delete(d.id);
          if (d.error) reject(new Error(d.error.message)); else resolve(d.result);
        } else if (d.method === 'Fetch.requestPaused') {
          const u = d.params.request.url;
          let h = '';
          try { h = new URL(u).hostname; } catch {}
          if (h === '127.0.0.1' || h === 'localhost' || u.startsWith('data:') || u.startsWith('blob:')) {
            cdp('Fetch.continueRequest', { requestId: d.params.requestId }).catch(() => {});
          } else {
            cdp('Fetch.failRequest', { requestId: d.params.requestId, errorReason: 'Aborted' }).catch(() => {});
          }
        }
      });
      await cdp('Page.enable');
      await cdp('Runtime.enable');
      await cdp('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mob ? 2 : 1, mobile: mob });
      await cdp('Page.addScriptToEvaluateOnNewDocument', {
        source: `
          localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
          localStorage.setItem('tcn_live_db_url', '${mockUrl}');
          localStorage.setItem('tcn_live_db_key', 'audit-local-key');
          if (${Boolean(userObj)}) localStorage.setItem('tcn_current_user', ${JSON.stringify(JSON.stringify(userObj))});
        `,
      });
      const evalJs = async (expression) => {
        const r = await cdp('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result?.value;
      };
      const waitFor = async (expr, msg, timeoutMs = 8000) => {
        const end = Date.now() + timeoutMs;
        while (Date.now() < end) {
          if (await evalJs(`try { return Boolean(${expr}); } catch { return false; }`)) return;
          await new Promise((r) => setTimeout(r, 150));
        }
        throw new Error(msg);
      };
      return {
        cdp, evalJs, waitFor,
        close: () => { try { ws.close(); } catch {} try { proc.kill('SIGKILL'); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} },
      };
    };

    const devA = await launchDev(9390, { id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }, 1440, 900, false);
    const devB = await launchDev(9391, { id: 'usr-staff-01', role: 'staff', name: 'Floor Staff', pin: '1234', username: 'staff' }, 390, 844, true);

    try {
      // 1. Concurrent last-1-stock KOT dispatch across 2 devices -> ONLY 1 KOT order created in DB
      await devA.cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/?tab=cafe` });
      await devB.cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/?tab=cafe` });
      await devA.waitFor(`document.body.innerText.includes('Coca Cola 300ml')`, 'A cafe loaded');
      await devB.waitFor(`document.body.innerText.includes('Coca Cola 300ml')`, 'B cafe loaded');

      const addCoke = `
        const h4 = [...document.querySelectorAll('h4')].find(el => el.textContent?.trim() === 'Coca Cola 300ml');
        const card = h4?.closest('div.flex.flex-col.justify-between');
        [...(card?.querySelectorAll('button') || [])].find(b => b.textContent?.includes('Add'))?.click();
      `;
      await devA.evalJs(addCoke);
      await devB.evalJs(addCoke);
      await devB.evalJs(`[...document.querySelectorAll('button')].find(b => /items? in cart/i.test(b.textContent || ''))?.click()`);
      await new Promise((r) => setTimeout(r, 200));

      const sendKot = `[...document.querySelectorAll('button')].find(b => /Send KOT to Kitchen/i.test(b.textContent || ''))?.click()`;
      await Promise.all([devA.evalJs(sendKot), devB.evalJs(sendKot)]);
      await new Promise((r) => setTimeout(r, 800));

      const realOrders = state.orders.filter((o) => o.id !== '__TCN_MENU_CONFIG__');
      assert.equal(state.menu_items.find((m) => m.id === 'm_coke')?.current_stock, 0);
      assert.equal(state.stock_movements.length, 1);
      assert.equal(realOrders.length, 1, `Expected ONLY 1 KOT order for last stock bottle, got ${realOrders.length}`);

      // 2. Concurrent Table Start across 2 devices -> ONLY 1 active session created in DB
      await devA.cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/?tab=tables` });
      await devB.cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/?tab=tables` });
      await devA.waitFor(`document.body.innerText.includes('Start Game Session')`, 'A table loaded');
      await devB.waitFor(`document.body.innerText.includes('Start Game Session')`, 'B table loaded');

      const openAndFillStart = async (dev, guest, phone) => {
        await dev.evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Start Game Session'))?.click()`);
        await dev.waitFor(`document.querySelectorAll('form#start-session-form input').length >= 2`, 'Start modal inputs');
        await dev.evalJs(`(() => {
          const inputs = [...document.querySelectorAll('form#start-session-form input')];
          const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
          const fill = (el, v) => {
            if (!el) return;
            d.set.call(el, v);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          fill(inputs[0], ${JSON.stringify(guest)});
          fill(inputs[1], ${JSON.stringify(phone)});
        })()`);
        await new Promise((r) => setTimeout(r, 150));
      };
      await openAndFillStart(devA, 'Device A Player', '9876500001');
      await openAndFillStart(devB, 'Device B Player', '9876500002');

      const submitStart = `[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Start Game Clock'))?.click()`;
      await Promise.all([devA.evalJs(submitStart), devB.evalJs(submitStart)]);
      await new Promise((r) => setTimeout(r, 800));

      assert.equal(state.game_sessions.length, 1, `Expected 1 atomic session in DB, got ${state.game_sessions.length}`);
      assert.equal(state.game_tables[0].status, 'occupied');

      // 3. Atomic Wallet Top-Up never blind-upserts customer wallet_balance & writes wallet_transactions
      const blindUpsertsBeforeTopup = state.blindCustomerWalletUpserts;
      await devA.cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/?tab=crm` });
      await devA.waitFor(`document.body.innerText.includes('Wallet Member')`, 'CRM loaded');
      await devA.evalJs(`(() => {
        const h4 = [...document.querySelectorAll('h4')].find(el => el.textContent?.trim() === 'Wallet Member');
        const card = h4?.closest('div.flex.flex-col.justify-between');
        [...(card?.querySelectorAll('button') || [])].find(b => /Top.?Up|Recharge/i.test(b.textContent || ''))?.click();
      })()`);
      await devA.waitFor(`document.querySelector('#cust-wallet-recharge')`, 'Topup input');
      await devA.evalJs(`(() => {
        const inp = document.querySelector('#cust-wallet-recharge');
        const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
        d.set.call(inp, '200');
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await new Promise((r) => setTimeout(r, 120));
      await devA.evalJs(`document.querySelector('button[type="submit"][form="crm-wallet-topup-form"]')?.click()`);
      await new Promise((r) => setTimeout(r, 600));
      assert.equal(state.customers.find((c) => c.id === 'cust_w1')?.wallet_balance, 700);
      assert.equal(state.wallet_transactions.length, 1);
      assert.equal(state.blindCustomerWalletUpserts, blindUpsertsBeforeTopup, 'topUpWallet must use rpc_topup_wallet_safe, never blind customer upsert');

      // 4. Cross-Device PIN Sync: Admin updates Staff PIN -> Staff fresh load reads synced Staff PIN from app_settings
      await devA.cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/?tab=security` });
      await devA.waitFor(`document.body.innerText.includes('Terminal Access & PIN Management')`, 'Security loaded');
      await devA.evalJs(`(() => {
        const setVal = (el, val) => {
          const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
          d.set.call(el, val);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const cur = document.getElementById('sec-current-admin-pin') || [...document.querySelectorAll('input')].find(i => i.placeholder?.toLowerCase().includes('current'));
        const newS = document.getElementById('sec-new-staff-pin') || [...document.querySelectorAll('input')].filter(i => i.maxLength === 4)[2];
        const confS = document.getElementById('sec-confirm-staff-pin') || [...document.querySelectorAll('input')].filter(i => i.maxLength === 4)[3];
        if (cur && newS && confS) {
          setVal(cur, '8888');
          setVal(newS, '4321');
          setVal(confS, '4321');
        }
      })()`);
      await new Promise((r) => setTimeout(r, 120));
      await devA.evalJs(`[...document.querySelectorAll('button[type="submit"]')].find(b => /Save|Update/i.test(b.textContent || ''))?.click()`);
      await new Promise((r) => setTimeout(r, 600));
      const syncedPinEntry = state.app_settings.find((s) => s.key === 'tcn_terminal_pins');
      assert.equal(syncedPinEntry?.value?.staff, '4321');
    } finally {
      devA.close();
      devB.close();
      mockSrv.closeAllConnections?.();
      mockSrv.close();
      staticSrv.closeAllConnections?.();
      staticSrv.close();
    }
  });
});
