// Runs Stockfish, and makes sure the page hears about it if its .wasm can't load.
// Stockfish leaves that as an unhandled rejection, which stays inside the worker. A thrown error doesn't.
addEventListener('unhandledrejection', (e) => {
  throw e.reason
})
importScripts('engine/stockfish-19-lite-single.js')
