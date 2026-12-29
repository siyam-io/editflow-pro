/**
 * EditFlow Pro — Live CDP Diagnostic & Smoke Test Harness
 * Connects to Adobe CEP remote debugging endpoints:
 *   - Premiere Pro 2026: http://127.0.0.1:8092/json
 *   - After Effects 2026: http://127.0.0.1:8093/json
 */

const TARGETS = [
  { host: 'PPRO', url: 'http://127.0.0.1:8092/json' },
  { host: 'AEFT', url: 'http://127.0.0.1:8093/json' },
];

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const consoleErrors = [];
    const exceptions = [];

    ws.addEventListener('open', () => {
      resolve({
        consoleErrors,
        exceptions,
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const id = nextId++;
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          ws.close();
        },
      });
    });

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        if (msg.params?.type === 'error') {
          consoleErrors.push(
            (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ')
          );
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        exceptions.push(
          msg.params?.exceptionDetails?.exception?.description ||
            msg.params?.exceptionDetails?.text ||
            'Unknown exception'
        );
      }
    });

    ws.addEventListener('error', (err) => reject(err));
  });
}

async function evalInPanel(client, expression) {
  const result = await client.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    return { ok: false, error: result.exceptionDetails.text };
  }
  return result.result?.value;
}

async function testTarget(target) {
  const pages = await fetchJson(target.url);
  if (!pages || pages.length === 0) {
    console.log(`\n[${target.host}] Not listening on ${target.url}`);
    return;
  }

  const page = pages.find((p) => p.title === 'EditFlow Pro') || pages[0];
  console.log(`\n========================================`);
  console.log(`[${target.host}] Connected to: ${page.title} (${page.url})`);
  console.log(`========================================`);

  const client = await createCdpClient(page.webSocketDebuggerUrl);
  try {
    await client.send('Runtime.enable');
    await client.send('Page.enable');

    // Reload panel so it always loads the latest built dist/
    await client.send('Page.reload', { ignoreCache: true });
    await new Promise((r) => setTimeout(r, 1200));

    // 1. Check CEP runtime & HostEnvironment
    const envCheck = await evalInPanel(
      client,
      `({
        hasCep: typeof window.__adobe_cep__ !== 'undefined',
        hostEnv: typeof window.__adobe_cep__ !== 'undefined' ? window.__adobe_cep__.getHostEnvironment() : null,
        extPath: typeof window.__adobe_cep__ !== 'undefined' ? window.__adobe_cep__.getSystemPath('extension') : null,
      })`
    );
    console.log('\n1. CEP Runtime Check:', JSON.stringify(envCheck, null, 2));

    // 2. Test explicit host engine loading via ExtendScript
    const extPathNorm = decodeURI(String(envCheck.extPath || '').replace(/^file:\/{2,3}/i, '')).replace(/\\/g, '/').replace(/\/+$/, '');
    const engineFile = target.host === 'PPRO' ? 'premiere.jsx' : 'aftereffects.jsx';
    const evalTest = await evalInPanel(
      client,
      `new Promise((resolve) => {
        const script = '(function(){ try { ' +
          'var j = new File("${extPathNorm}/host/json2.jsx"); ' +
          'if (!j.exists) return "NO_JSON2:" + j.fsName; ' +
          '$.evalFile(j); ' +
          'var s = new File("${extPathNorm}/host/${engineFile}"); ' +
          'if (!s.exists) return "NO_ENGINE:" + s.fsName; ' +
          '$.evalFile(s); ' +
          'return "LOADED|hasEditFlow=" + (typeof $.global.EditFlow) + "|hasContext=" + (typeof $.global.EditFlow.getHostContext) + "|hasPunch=" + (typeof $.global.EditFlow.applyPunchIn); ' +
        '} catch(e) { return "EX:" + e.toString() + " line:" + e.line; } })()';
        window.__adobe_cep__.evalScript(script, (res) => resolve(res));
      })`
    );
    console.log('\n2. ExtendScript Engine Load Test:', evalTest);

    // 3. Test every core EditFlow function directly in ExtendScript
    const actions = [
      ['getHostContext', '{}'],
      [
        'applyPunchIn',
        JSON.stringify({
          startScale: 100,
          targetScale: 112,
          durationSec: 0.45,
          easing: 'bezier',
          applyTo: 'playhead',
        }),
      ],
      [
        'applySlowPush',
        JSON.stringify({ direction: 'in', startScale: 100, endScale: 108 }),
      ],
      [
        'generateMograph',
        JSON.stringify({
          templateId: 'chapter-card',
          numberLabel: '01',
          title: 'Live Test Chapter',
          durationSec: 3.0,
          extensionPath: extPathNorm,
          profile: {
            colors: { accent: '#3B82F6', background: '#0D0F14', primary: '#FFFFFF' },
          },
        }),
      ],
      [
        'autoSyncSfx',
        JSON.stringify({
          category: 'whoosh',
          target: 'playhead',
          audioTrack: 'A2',
          gainDb: -10,
          extensionPath: extPathNorm,
        }),
      ],
      [
        'autoReframe',
        JSON.stringify({
          aspectRatio: '9:16',
          mode: 'create-sequence',
          autoTrackSubject: true,
          scaleStrategy: 'fill-center',
        }),
      ],
    ];

    console.log('\n3. Live Host Action Tests:');
    for (const [fn, payloadJson] of actions) {
      const escaped = payloadJson
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\n/g, '\\n');
      const res = await evalInPanel(
        client,
        `new Promise((resolve) => {
          const script = '(function(){ try { return $.global.EditFlow.${fn}(\\'${escaped}\\'); } catch(e) { return $.global.JSON.stringify({ok:false, action:"${fn}", error:String(e), line:e.line}); } })()';
          window.__adobe_cep__.evalScript(script, (r) => resolve(r));
        })`
      );
      console.log(`   - ${fn}: ${res}`);
    }

    // 4. Inspect footer status text in live DOM
    const domStatus = await evalInPanel(
      client,
      `document.querySelector('footer')?.innerText || ''`
    );
    console.log('\n4. Live Panel Footer Text:', JSON.stringify(domStatus));

    console.log('\n5. Console Errors:', client.consoleErrors.length, client.consoleErrors);
    console.log('6. Uncaught Exceptions:', client.exceptions.length, client.exceptions);
  } finally {
    client.close();
  }
}

for (const t of TARGETS) {
  await testTarget(t);
}
