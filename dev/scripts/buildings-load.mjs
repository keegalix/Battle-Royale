// How long the game takes until it is ready, and how much memory it holds then.
export default async api => { await api.ready(); api.log(JSON.stringify(await api.ev(`({ ready: Math.round(performance.now()), heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6), totalMB: Math.round(performance.memory.totalJSHeapSize / 1e6), geos: br.info().geos, B: window.msB, P: window.msP })`))); };
