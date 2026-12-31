// Starts the unmodified Stockfish script and reports its load failures.
// Stockfish.js leaves a failed .wasm download as an unhandled promise rejection,
// which never reaches the page's worker.onerror. Rethrowing it outside the promise does.
self.addEventListener('unhandledrejection', (event) => {
  setTimeout(() => {
    throw event.reason;
  });
});
// The .wasm location comes from this worker's URL hash, as Stockfish.js expects.
importScripts('stockfish-19-lite-single.js');
