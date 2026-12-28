# Chess Video to PGN

Download [standalone.html](standalone.html) and open it in a current Edge or Chrome browser. It contains the entire app and works directly from disk without installation or a server. The video is processed locally in your browser.

For development, open [index.html](index.html) or run `node build-standalone.js` after changing the source files to rebuild the portable version.

## Analyze a game

After conversion, click **Analyze this PGN**. You can also expand **Analyze a different PGN**, paste a game and click **Load and analyze PGN**. The analysis runs locally with Stockfish. No account or upload is required.

Select a move or click the evaluation graph to inspect the position, evaluation and suggested engine line. The vertical advantage bar shows White's evaluation at the selected position. Positive evaluations favor White. Choose a longer time per position for a deeper search. Analysis takes roughly that time multiplied by the number of positions, plus startup and processing time. You can stop it at any point.

Player strips use the PGN's White, Black, WhiteElo and BlackElo tags when present. They show pieces captured by each player and the current material lead in pawn units. Pawns count 1, knights and bishops 3, rooks 5 and queens 9. Material is separate from Stockfish's positional evaluation. Captures and material update while navigating or exploring a variation.

The opening card identifies the most recent catalogued position in the first 20 moves of the game, including transpositions. It shows the ECO code, the matching moves and study notes for common opening families. Opening names come from the [Lichess chess-openings dataset](https://github.com/lichess-org/chess-openings), distributed under CC0. The source TSV files and license are in `openings/`. Run `node build-openings.js` to regenerate the index.

**Explore engine line** starts before the selected game move and shows the engine's recommended alternative for that turn. The variation controls let you step back to the decision point or forward through the continuation.

Click or drag pieces on the analysis board to explore legal moves. Highlighted squares show legal destinations. Use **Explore this suggested line** to start from the position before a selected move, or **Explore engine line** for the current position. Step through the variation and click **Return to game** to restore the PGN. Exploratory positions are not evaluated or saved to the PGN.

Stockfish 19 Full and Lite run locally in a browser worker. Full uses the larger network and is the default. When opening standalone.html directly from disk, select `engine/stockfish-19-single.wasm` in the Full engine file picker once per page load. Lite is embedded in standalone.html and needs no additional file. When served over HTTP, both files load automatically. Full is a single-threaded browser build and can be slower than native Stockfish.

The labels are app heuristics, independent of Chess.com. **Brilliant** requires a near-best move that offers a knight, bishop, rook or queen, an engine reply that takes it, a net material investment of at least two points and a sound evaluation. It excludes positions where the best alternative is already evaluated at +3.00 or better for the mover. **Great** marks a best move that is substantially better than the next alternative or crosses an evaluation threshold. Other labels use the engine's preferred move and estimated evaluation loss.

These choices draw on [Chess.com's classification guide](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc) and [discussion of brilliant moves on Lichess](https://lichess.org/forum/lichess-feedback/brilliant-moves-in-lichess). The app does not reproduce Chess.com's algorithm. It only detects sacrifices captured in the immediate engine reply, so delayed or declined sacrifices can be missed. Short searches can also change the assessment. Review the suggested line before drawing conclusions.

The bundled Stockfish.js engine is distributed under GPLv3. See [engine/NOTICE.txt](engine/NOTICE.txt) and [engine/Copying.txt](engine/Copying.txt) for its license and source information. The app's own code remains MIT licensed. The standalone file includes the engine and is therefore larger than the source HTML.

## Convert a recording

1. Choose your MP4. Seek to a clear frame showing the standard starting position before the first move.
2. Drag around the full chessboard in the preview. Include all 64 squares, excluding surrounding labels and borders. Select the side at the bottom.
3. Click **Set initial position here**, then **Scan video**. No changes to recording speed are needed.
4. When scanning pauses for review, compare the frame with the reconstructed board. Select the actual legal move and click **Accept move**, or skip a frame that contains no move. Click **Scan video** to resume.
5. If a move was missed, use **Undo move** to rewind or add a legal move manually. After manually entering moves, seek to the matching clear frame and click **Use current frame as reference** before resuming. Click a move in the list to seek to its preceding reference frame.
6. Check the full move list, set the game result if known, and download or copy the PGN. Moves reconstructed across a video transition are marked with ≈. You can include or omit comments about these transitions in the PGN.

## Limitations

The scanner reads the MP4 sample timing tables and seeks to each video frame. For unsupported containers or fragmented MP4 files, it falls back to seeking at 120 samples per second. Scanning may take longer than the recording itself.

It learns piece shapes from the starting board, normalizes each square against its background and scores legal continuations. It waits for a stable position and can infer sequences of up to three plies when intermediate positions pass quickly. Castling, en passant and promotion are supported by the chess rules. Promotions require review.

The board must remain fixed and show the standard starting position. Arrows, pop-ups, board resizing, unusual piece themes, dropped frames or missing positions can still cause errors. Automatic matches are heuristic and may be wrong even when scanning does not pause. Moves absent from the recording cannot be reliably recovered. Verify the move list before export. Codec support depends on the browser.

## Tests

With Node.js installed, run `node test-chess.js`, `node test-vision.js`, `node test-mp4.js`, `node test-analysis.js` and `node test-opening.js` from this directory to check legal moves, synthetic piece recognition, MP4 timing, analysis labels and opening identification.

An optional offline recording diagnostic requires Python with OpenCV and NumPy. Run `node test-recording.cjs video.mp4 x y width height w|b [output.pgn]`, using the board rectangle in source-video pixels and the side at the bottom. It reports the first review pause and can save the extracted PGN. Recordings stay local.
