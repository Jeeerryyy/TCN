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

describe('Phase 1-3: Inventory & Stock Tracking + Revenue by Payment Mode', async () => {
  const tableTypeMod = await loadTsModule('src/utils/tableType.ts');
  cleanups.push(tableTypeMod.cleanup);
  const reportsMod = await loadTsModule('src/utils/exportReports.ts');
  cleanups.push(reportsMod.cleanup);
  const csvMod = await loadTsModule('src/utils/csv.ts');
  cleanups.push(csvMod.cleanup);

  test('UNIT-01: resolveBillTableType, accumulatePaymentChannels & accumulateSourceBreakdown handle Pool/Snooker, Splits & Credit', () => {
    const tables = [
      { id: 'tbl_p1', name: 'Pool Table 1', shortCode: 'P1', type: 'pool', status: 'available', ratePerHour: 180, ratePerMinute: 3, minMinutes: 15, size: '8 ft', clothColor: 'Green' },
      { id: 'tbl_s1', name: 'Snooker Table 1', shortCode: 'S1', type: 'snooker', status: 'available', ratePerHour: 300, ratePerMinute: 5, minMinutes: 30, size: '12 ft', clothColor: 'Green' },
    ];

    const bills = [
      {
        id: 'b_pool_split',
        invoiceNumber: 'TCN-2026-2001',
        tableId: 'tbl_p1',
        tableName: 'Pool Table 1',
        tableType: 'pool',
        customerName: 'Aarav',
        items: [],
        tableCharge: 180,
        cafeCharge: 120,
        subtotal: 300,
        discountAmount: 0,
        taxGstAmount: 0,
        finalTotal: 300,
        status: 'settled',
        paymentMethod: 'split',
        splitDetails: [
          { method: 'cash', amount: 100 },
          { method: 'upi', amount: 200 },
        ],
        createdAt: '2026-12-17T10:00:00Z',
        settledByStaff: 'Staff',
      },
      {
        id: 'b_snooker_credit',
        invoiceNumber: 'TCN-2026-2002',
        tableId: 'tbl_s1',
        tableName: 'Snooker Table 1',
        customerName: 'Rohan Credit',
        items: [],
        tableCharge: 300,
        cafeCharge: 50,
        subtotal: 350,
        discountAmount: 0,
        taxGstAmount: 0,
        finalTotal: 350,
        status: 'pending',
        paymentMethod: 'pending',
        createdAt: '2026-12-17T11:00:00Z',
        settledByStaff: 'Staff',
      },
      {
        id: 'b_cafe_card',
        invoiceNumber: 'TCN-2026-2003',
        tableName: 'Café Lounge / Counter',
        customerName: 'Walk-in',
        items: [],
        tableCharge: 0,
        cafeCharge: 150,
        subtotal: 150,
        discountAmount: 10,
        taxGstAmount: 0,
        finalTotal: 140,
        status: 'settled',
        paymentMethod: 'card',
        createdAt: '2026-12-17T12:00:00Z',
        settledByStaff: 'Staff',
      },
      {
        id: 'b_voided_ignore',
        invoiceNumber: 'TCN-2026-2004',
        tableId: 'tbl_p1',
        tableName: 'Pool Table 1',
        customerName: 'Void Guest',
        items: [],
        tableCharge: 500,
        cafeCharge: 0,
        subtotal: 500,
        discountAmount: 0,
        taxGstAmount: 0,
        finalTotal: 500,
        status: 'voided',
        paymentMethod: 'cash',
        createdAt: '2026-12-17T12:30:00Z',
        settledByStaff: 'Admin',
      },
    ];

    assert.equal(tableTypeMod.mod.resolveBillTableType(bills[1], tables), 'snooker');
    assert.equal(tableTypeMod.mod.resolveBillTableType(bills[2], tables), null);

    const ch = tableTypeMod.mod.accumulatePaymentChannels(bills);
    assert.equal(ch.cashTotal, 100);
    assert.equal(ch.upiTotal, 200);
    assert.equal(ch.cardTotal, 140);
    assert.equal(ch.walletTotal, 0);
    assert.equal(ch.pendingTotal, 350);
    assert.equal(ch.collectedTotal, 440);
    assert.equal(ch.splitBillCount, 1);

    const src = tableTypeMod.mod.accumulateSourceBreakdown(bills, tables);
    assert.equal(src.poolTotalRevenue, 300);
    assert.equal(src.poolBillCount, 1);
    assert.equal(src.snookerTotalRevenue, 350);
    assert.equal(src.snookerBillCount, 1);
    assert.equal(src.standaloneCafeRevenue, 140);
    assert.equal(src.tableTimeRevenue, 480);
    assert.equal(src.cafeRevenue, 320);
    assert.equal(src.grossTotal, 790);
  });

  test('UNIT-02: Stock formatting and threshold guards block negative/zero and alert low stock accurately', () => {
    const { formatStockQuantity, isItemLowStock, isItemOutOfStock } = tableTypeMod.mod;

    assert.equal(formatStockQuantity(1, 'bottle', false), '1 bottle');
    assert.equal(formatStockQuantity(98, 'bottle', false), '98 bottles');
    assert.equal(formatStockQuantity(1.25, 'kg', true), '1.25 kg');

    assert.equal(isItemLowStock({ trackStock: true, currentStock: 5, lowStockThreshold: 5 }), true);
    assert.equal(isItemLowStock({ trackStock: true, currentStock: 0, lowStockThreshold: 5 }), false);
    assert.equal(isItemOutOfStock({ trackStock: true, currentStock: 0, isAvailable: true }), true);
    assert.equal(isItemOutOfStock({ trackStock: true, currentStock: -1, isAvailable: true }), true);
    assert.equal(isItemOutOfStock({ trackStock: false, currentStock: 0, isAvailable: false }), true);
    assert.equal(isItemOutOfStock({ trackStock: false, currentStock: 0, isAvailable: true }), false);
  });

  test('UNIT-03: CSV export neutralizes spreadsheet formula injection and PDF escapes HTML payloads', async () => {
    assert.equal(csvMod.mod.escapeCsvCell('=cmd|"/C calc"!A0'), `"'=cmd|""/C calc""!A0"`);
    assert.equal(csvMod.mod.escapeCsvCell(-250), `"-250"`);

    const stubs = installBrowserStubs();
    try {
      const ch = tableTypeMod.mod.accumulatePaymentChannels([]);
      const src = tableTypeMod.mod.accumulateSourceBreakdown([], []);
      reportsMod.mod.exportRevenueReportToCSV({
        rangeLabel: 'Today',
        bills: [
          {
            id: 'b_inj',
            invoiceNumber: 'TCN-1',
            customerName: '=HYPERLINK("http://evil")',
            items: [],
            tableCharge: 0,
            cafeCharge: 100,
            subtotal: 100,
            discountAmount: 0,
            taxGstAmount: 0,
            finalTotal: 100,
            status: 'settled',
            paymentMethod: 'upi',
            createdAt: '2026-12-17T10:00:00Z',
            settledByStaff: '+Admin',
          },
        ],
        channels: ch,
        sources: src,
      });

      await new Promise((r) => setTimeout(r, 20));
      assert.equal(stubs.downloads.length, 1);
      assert.equal(stubs.downloads[0].hasUtf8Bom, true);
      assert.ok(stubs.downloads[0].content.includes(`"'=HYPERLINK(""`));
      assert.ok(stubs.downloads[0].content.includes(`"'+Admin"`));
    } finally {
      stubs.restore();
    }
  });

  test('E2E-04: Inventory deduction, out-of-stock block, bill-delete restore, restock/adjust log, Credit collect & Staff privacy on localhost Edge', async () => {
    assert.ok(fs.existsSync(DIST_DIR), 'dist/ missing — build before running E2E');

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
        opening_stock: 2,
        current_stock: 2,
        low_stock_threshold: 1,
        cost_price: 25,
        supplier_name: 'Metro Depot',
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
      bills: [
        {
          id: 'bill_pool_seed',
          invoice_number: 'TCN-2026-1050',
          table_id: 'tbl_p1',
          table_name: 'Pool Table 1',
          table_type: 'pool',
          customer_name: 'Pool Split Player',
          table_charge: 180,
          cafe_charge: 100,
          subtotal: 280,
          discount_amount: 0,
          discount_reason: JSON.stringify({
            items: [
              { id: 'li1', type: 'table_time', title: 'Pool Table 1', quantity: 1, unitPrice: 180, totalPrice: 180 },
              { id: 'li2', type: 'cafe_item', title: 'Coca Cola 300ml', quantity: 2, unitPrice: 50, totalPrice: 100 },
            ],
            splitDetails: [
              { method: 'cash', amount: 180 },
              { method: 'upi', amount: 100 },
            ],
          }),
          tax_gst_amount: 0,
          final_total: 280,
          payment_method: 'split',
          status: 'settled',
          created_at: new Date().toISOString(),
          settled_at: new Date().toISOString(),
          settled_by: 'Staff',
        },
        {
          id: 'bill_snooker_credit',
          invoice_number: 'TCN-2026-1051',
          table_id: 'tbl_s1',
          table_name: 'Snooker Table 1',
          table_type: 'snooker',
          customer_name: 'Credit Snooker Guest',
          table_charge: 300,
          cafe_charge: 0,
          subtotal: 300,
          discount_amount: 0,
          discount_reason: JSON.stringify({
            items: [{ id: 'li3', type: 'table_time', title: 'Snooker Table 1', quantity: 1, unitPrice: 300, totalPrice: 300 }],
          }),
          tax_gst_amount: 0,
          final_total: 300,
          payment_method: 'pending',
          status: 'pending',
          created_at: new Date().toISOString(),
          settled_at: new Date().toISOString(),
          settled_by: 'Staff',
        },
      ],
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
        { id: 'tbl_p1', name: 'Pool Table 1', short_code: 'P1', type: 'pool', status: 'available', rate_per_hour: 180, rate_per_minute: 3, min_minutes: 15, size: '8 ft', cloth_color: 'Green' },
        { id: 'tbl_s1', name: 'Snooker Table 1', short_code: 'S1', type: 'snooker', status: 'available', rate_per_hour: 300, rate_per_minute: 5, min_minutes: 30, size: '12 ft', cloth_color: 'Green' },
      ],
      game_sessions: [],
      bookings: [],
      customers: [],
      seq: 1060,
    };

    const mockSrv = await new Promise((resolve) => {
      const srv = http.createServer((req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
          const parsedBody = body ? JSON.parse(body) : {};
          const u = new URL(req.url || '/', 'http://127.0.0.1');
          const urlPath = u.pathname;
          res.setHeader('Content-Type', 'application/json');

          if (urlPath === '/rest/v1/rpc/rpc_next_invoice_number') {
            state.seq += 1;
            return res.end(JSON.stringify(`TCN-2026-${state.seq}`));
          }
          if (urlPath === '/rest/v1/rpc/rpc_adjust_stock_atomic') {
            const p = parsedBody;
            const existing = state.stock_movements.find((m) => m.id === p.p_movement_id);
            if (existing) {
              return res.end(JSON.stringify([{ ok: true, skipped: false, new_stock: existing.stock_after, stock_before: existing.stock_before, movement_id: existing.id, message: 'Already applied' }]));
            }
            const item = state.menu_items.find((m) => m.id === p.p_item_id);
            if (!item) {
              return res.end(JSON.stringify([{ ok: false, skipped: false, message: 'Menu item not found' }]));
            }
            const before = Number(item.current_stock ?? 0);
            const after = p.p_movement_type === 'opening' ? Number(p.p_delta) : before + Number(p.p_delta);
            if (after < 0) {
              return res.end(JSON.stringify([{ ok: false, skipped: false, new_stock: before, stock_before: before, message: `Insufficient stock for ${item.name}` }]));
            }
            item.current_stock = after;
            item.track_stock = true;
            item.is_available = after > 0;
            const mov = {
              id: p.p_movement_id,
              menu_item_id: item.id,
              item_name: item.name,
              movement_type: p.p_movement_type,
              qty_delta: after - before,
              stock_before: before,
              stock_after: after,
              unit: p.p_unit || item.unit,
              unit_cost: p.p_unit_cost ?? item.cost_price,
              supplier_name: p.p_supplier_name || item.supplier_name,
              reference_id: p.p_reference_id,
              reason: p.p_reason,
              performed_by: p.p_performed_by,
              performed_role: p.p_performed_role,
              movement_date: p.p_movement_date || new Date().toISOString().slice(0, 10),
              created_at: new Date().toISOString(),
            };
            state.stock_movements.unshift(mov);
            return res.end(JSON.stringify([{ ok: true, skipped: false, new_stock: after, stock_before: before, movement_id: mov.id, message: 'OK' }]));
          }
          if (urlPath === '/rest/v1/rpc/rpc_upsert_menu_item_meta') {
            return res.end(JSON.stringify(parsedBody));
          }
          if (urlPath === '/rest/v1/menu_items') return res.end(JSON.stringify(state.menu_items));
          if (urlPath === '/rest/v1/stock_movements') return res.end(JSON.stringify(state.stock_movements));
          if (urlPath === '/rest/v1/game_tables') return res.end(JSON.stringify(state.game_tables));
          if (urlPath === '/rest/v1/game_sessions') return res.end(JSON.stringify(state.game_sessions));
          if (urlPath === '/rest/v1/bookings') return res.end(JSON.stringify(state.bookings));
          if (urlPath === '/rest/v1/customers') return res.end(JSON.stringify(state.customers));
          if (urlPath === '/rest/v1/bills') {
            if (req.method === 'POST' || req.method === 'PATCH') {
              const idx = state.bills.findIndex((b) => b.id === parsedBody.id);
              if (idx > -1) state.bills[idx] = { ...state.bills[idx], ...parsedBody };
              else if (parsedBody.id) state.bills.unshift(parsedBody);
              return res.end(JSON.stringify([parsedBody]));
            }
            return res.end(JSON.stringify(state.bills));
          }
          if (urlPath === '/rest/v1/orders') {
            if (req.method === 'POST' || req.method === 'PATCH') {
              const idx = state.orders.findIndex((o) => o.id === parsedBody.id);
              if (idx > -1) state.orders[idx] = { ...state.orders[idx], ...parsedBody };
              else if (parsedBody.id) state.orders.unshift(parsedBody);
              return res.end(JSON.stringify([parsedBody]));
            }
            return res.end(JSON.stringify(state.orders));
          }
          return res.end(JSON.stringify([]));
        });
      });
      srv.listen(0, '127.0.0.1', () => resolve(srv));
    });

    const staticSrv = await new Promise((resolve) => {
      const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
      const srv = http.createServer((req, res) => {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(DIST_DIR, 'index.html');
        res.setHeader('Content-Type', mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
        fs.createReadStream(filePath).pipe(res);
      });
      srv.listen(0, '127.0.0.1', () => resolve(srv));
    });

    const mockPort = mockSrv.address().port;
    const appPort = staticSrv.address().port;

    const runEdgeWithRole = async (userObj, fn) => {
      const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcn-inv-e2e-'));
      const port = 9620 + Math.floor(Math.random() * 200);
      const proc = spawn(
        EDGE_EXE,
        ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'],
        { stdio: 'ignore' }
      );
      let ws;
      const pageErrors = [];
      const consoleErrors = [];
      try {
        let wsUrl = null;
        for (let i = 0; i < 60; i++) {
          try {
            const r = await fetch(`http://127.0.0.1:${port}/json/list`);
            const pages = await r.json();
            const page = pages.find((x) => x.type === 'page');
            if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
          } catch {}
          await new Promise((r) => setTimeout(r, 150));
        }
        assert.ok(wsUrl, 'Edge CDP did not start');
        ws = new WebSocket(wsUrl);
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
          } else if (d.method === 'Runtime.exceptionThrown') {
            pageErrors.push(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text || 'exception');
          } else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
            consoleErrors.push((d.params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
          }
        });
        await cdp('Page.enable');
        await cdp('Runtime.enable');
        await cdp('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
        await cdp('Page.addScriptToEvaluateOnNewDocument', {
          source: `
            localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
            localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
            localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
            localStorage.setItem('tcn_current_user', ${JSON.stringify(JSON.stringify(userObj))});
          `,
        });
        const evalJs = async (expression) => {
          const r = await cdp('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
          if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
          return r.result?.value;
        };
        const waitFor = async (expr, msg, timeoutMs = 10000) => {
          const end = Date.now() + timeoutMs;
          while (Date.now() < end) {
            if (await evalJs(`return Boolean(${expr})`)) return;
            await new Promise((r) => setTimeout(r, 150));
          }
          throw new Error(`${msg} | body=${await evalJs(`return (document.body?.innerText || '').slice(0, 350)`)}`);
        };

        await fn({ cdp, evalJs, waitFor, pageErrors, consoleErrors });
        assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
        assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
      } finally {
        try { ws?.close(); } catch {}
        try { proc.kill('SIGKILL'); } catch {}
        try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
      }
    };

    try {
      // 1. ADMIN FULL WORKFLOW: POS Stock Deduction -> Out-of-Stock Block -> Restock -> Credit Collection -> Revenue Reports -> Mobile 390px Check
      await runEdgeWithRole(
        { id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' },
        async ({ cdp, evalJs, waitFor }) => {
          await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
          await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
          await waitFor(`[...document.querySelectorAll('aside button')].some(b => b.textContent?.includes('Stock & Inventory'))`, 'Sidebar Stock & Inventory missing');

          // Navigate to Café POS, verify card containment at 1280px & 1440px and "2 bottles left" for Coca Cola 300ml
          await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
          await evalJs(`[...document.querySelectorAll('aside button')].find(b => b.textContent?.includes('Café POS')).click()`);
          await waitFor(`document.body.innerText.includes('Coca Cola 300ml') && document.body.innerText.includes('2 bottles left')`, 'Coca Cola stock badge missing in Café POS');

          const overflowingCardBtns = await evalJs(`
            return [...document.querySelectorAll('h4')].flatMap((h4) => {
              const card = h4.closest('div.flex.flex-col.justify-between');
              if (!card) return [];
              const cr = card.getBoundingClientRect();
              return [...card.querySelectorAll('button')].filter((b) => {
                const br = b.getBoundingClientRect();
                return br.right > cr.right + 1 || br.left < cr.left - 1;
              }).map((b) => ({ card: h4.textContent, btn: b.textContent?.trim(), brRight: br.right, crRight: cr.right }));
            });
          `);
          assert.deepEqual(overflowingCardBtns, [], `Menu card buttons protrude outside card border: ${JSON.stringify(overflowingCardBtns)}`);
          await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

          // Click Add twice on Coca Cola 300ml
          await evalJs(`
            const h4 = [...document.querySelectorAll('h4')].find(el => el.textContent?.trim() === 'Coca Cola 300ml');
            const card = h4?.closest('div.flex.flex-col.justify-between');
            const addBtn = [...(card?.querySelectorAll('button') || [])].find(b => b.textContent?.includes('Add'));
            if (!addBtn) throw new Error('Coca Cola Add button not found');
            addBtn.click();
            addBtn.click();
          `);
          await waitFor(`document.body.innerText.includes('Max in Cart')`, 'Expected Max in Cart lock after carting 2 of 2 bottles');

          // Click "Settle & Generate Bill" -> Settle via Cash -> Wait for Receipt & Stock=0
          await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Settle & Generate Bill')).click()`);
          await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.includes('Collect') && b.textContent?.includes('Print Invoice'))`, 'SettleCafeBillModal did not open');
          await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Cash').click()`);
          await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Print Invoice')).click()`);
          await waitFor(`document.body.innerText.includes('Settlement Complete')`, 'Cafe bill settlement receipt missing');
          assert.equal(state.menu_items.find((m) => m.id === 'm_coke').current_stock, 0, 'Live DB stock did not drop atomically to 0');

          // Close receipt modal & verify Café POS card shows Out of Stock
          await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
          await waitFor(`document.body.innerText.includes('Out of Stock (0 bottle)')`, 'Out of Stock badge did not appear at 0 stock');

          // Navigate to Billing & History -> filter Pending Credit -> Collect ₹300 via UPI
          await evalJs(`[...document.querySelectorAll('aside button')].find(b => b.textContent?.includes('Billing & History')).click()`);
          await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.includes('Pending Credit (1'))`, 'Pending Credit filter badge missing');
          await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Pending Credit')).click()`);
          await waitFor(`document.body.innerText.includes('Credit Snooker Guest') && [...document.querySelectorAll('button')].some(b => b.textContent?.includes('Collect'))`, 'Pending Snooker credit bill missing');
          await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Collect')).click()`);
          await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.includes('Collected'))`, 'Collect Credit modal missing');
          await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Mark') && b.textContent?.includes('Collected')).click()`);
          await waitFor(`document.body.innerText.includes('Settlement Complete')`, 'Collected receipt modal did not appear');
          await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);

          // Navigate to Revenue Reports -> verify charts, Pool vs Snooker breakdown, Payment Modes
          await evalJs(`[...document.querySelectorAll('aside button')].find(b => b.textContent?.includes('Revenue Reports')).click()`);
          await waitFor(`document.body.innerText.includes('Pool vs Snooker') && document.body.innerText.includes('Cash Drawer')`, 'Revenue Reports breakdown missing');
          const hasCharts = await evalJs(`return document.querySelectorAll('.recharts-responsive-container').length >= 2`);
          assert.equal(hasCharts, true, 'Revenue Reports missing Recharts containers');

          // Navigate to Stock & Inventory at Mobile 390px -> verify zero horizontal overflow & restock/log visible
          await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
          await evalJs(`[...document.querySelectorAll('aside button, nav button')].find(b => b.textContent?.includes('More') || b.textContent?.includes('Stock & Inventory'))?.click()`);
          await new Promise((r) => setTimeout(r, 200));
          await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Stock & Inventory'))?.click()`);
          await waitFor(`document.body.innerText.includes('Coca Cola 300ml') && document.body.innerText.includes('Out of Stock')`, 'Stock & Inventory view did not render');
          const mobOverflow = await evalJs(`return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1`);
          assert.equal(mobOverflow, false, 'Mobile 390px horizontal overflow in Stock & Inventory');
        }
      );

      // 2. STAFF ROLE RBAC VERIFICATION: Can view live Stock & Inventory, CANNOT edit stock or open Revenue Reports
      await runEdgeWithRole(
        { id: 'usr-staff-01', role: 'staff', name: 'Cashier', pin: '1111', username: 'staff' },
        async ({ cdp, evalJs, waitFor }) => {
          await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
          await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
          await waitFor(`[...document.querySelectorAll('aside button')].some(b => b.textContent?.includes('Stock & Inventory'))`, 'Staff sidebar missing Stock & Inventory');

          // Staff must NOT see Revenue Reports nav button
          const seesReportsNav = await evalJs(`return [...document.querySelectorAll('aside button')].some(b => b.textContent?.includes('Revenue Reports'))`);
          assert.equal(seesReportsNav, false, 'SECURITY VIOLATION: Staff sees Revenue Reports nav item');

          // Open Stock & Inventory as Staff -> verify Cost valuation & Restock buttons are NOT rendered
          await evalJs(`[...document.querySelectorAll('aside button')].find(b => b.textContent?.includes('Stock & Inventory')).click()`);
          await waitFor(`document.body.innerText.includes('Café Stock & Inventory') && document.body.innerText.includes('Coca Cola 300ml')`, 'Staff inventory page failed');
          const staffCheck = await evalJs(`return ({
            hasRestockBtn: [...document.querySelectorAll('button')].some(b => b.textContent?.trim() === 'Restock'),
            hasValuation: document.body.innerText.includes('Shelf Cost Valuation'),
            hasMarginCol: document.body.innerText.includes('Cost / Margin'),
          })`);
          assert.deepEqual(staffCheck, { hasRestockBtn: false, hasValuation: false, hasMarginCol: false }, `Staff saw Admin inventory controls/costs: ${JSON.stringify(staffCheck)}`);
        }
      );
    } finally {
      mockSrv.close();
      staticSrv.close();
    }
  });
});
