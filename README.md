# Chess Video to PGN

Open [index.html](index.html) in a current Edge or Chrome browser. No installation or server is required. The video is processed locally in your browser.

## Convert a recording

1. Choose your MP4. Seek to a clear frame showing the standard starting position before the first move.
2. Drag around the full chessboard in the preview. Include all 64 squares, excluding surrounding labels and borders. Select the side at the bottom.
3. Click **Set initial position here**, then **Scan video**. Use 0.25 s sampling for faster games.
4. When scanning pauses for review, compare the frame with the reconstructed board. Select the actual legal move and click **Accept move**, or skip a frame that contains no move. Click **Scan video** to resume.
5. If a move was missed, use **Undo move** to rewind or add a legal move manually. After manually entering moves, seek to the matching clear frame and click **Use current frame as reference** before resuming. Click a move in the list to seek to its preceding reference frame.
6. Check the full move list, set the game result if known, and download or copy the PGN.

## Limitations

The detector compares square images and ranks legal moves by the squares that changed. It assumes a fixed, rectangular, top-down board, a standard starting position and a recording that shows every move. It supports castling, en passant and promotion in the chess rules. Promotions require manual review.

Animated moves, board highlights, arrows, pop-ups, dropped frames, a changing board size or orientation, and rapid moves can cause incorrect or missed detections. Automatic matches are heuristic and may be wrong even when scanning does not pause. The app cannot reliably recover moves absent from the recording. Use the move list and video to verify the result. Codec support depends on the browser.

## Tests

With Node.js installed, run `node test-chess.js` from this directory to check legal move generation and special moves.
