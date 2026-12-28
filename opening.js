// Opening positions include castling rights and legal en passant availability.
const Opening=(()=>{
  function key(s){
    const ep=s.ep>=0&&Chess.legal(s).some(m=>m.ep)?Chess.square(s.ep):'-';
    return s.b.map(p=>p||'.').join('')+' '+s.turn+' '+(s.rights||'-')+' '+ep;
  }
  function lookup(positions){
    let found=null;
    for(let i=1;i<positions.length;i++){
      const entry=OpeningData[key(positions[i])];
      if(entry)found={eco:entry[0],name:entry[1],ply:i};
    }
    return found;
  }
  const ideas=[
    [/^Sicilian Defense/,'Black challenges the center with the c-pawn. Study the d4 break, central pawn structure and opposite-side attacking chances.'],
    [/^French Defense/,'Black builds a pawn chain with ...e6 and ...d5. Study pressure on d4 and the ...c5 or ...f6 breaks.'],
    [/^Caro-Kann Defense/,'Black challenges e4 with ...c6 and ...d5. Watch for the light-squared bishop and central pawn breaks.'],
    [/^Italian Game/,'White develops the bishop toward f7. Study rapid development, castling and the timing of d4.'],
    [/^Ruy Lopez/,'White attacks the knight defending e5. Study pressure on the center and the timing of c3 and d4.'],
    [/^Three Knights Opening/,'White develops both knights early. Study the timing of d4 and watch for ...Bb4 pins or ...Bc5 pressure on f2.'],
    [/^Four Knights Game/,'Both sides develop their knights early. Watch for central breaks and tactical threats along the open diagonals.'],
    [/^Scotch Game/,'White opens the center early with d4. Study piece activity and the resulting open files.'],
    [/^Petrov's Defense|^Petrov Defense/,'Black counters in the center with ...Nf6. Study the central exchanges and development.'],
    [/^Philidor Defense/,'Black supports e5 with ...d6. Study White’s central space and Black’s freeing breaks.'],
    [/^Queen's Gambit/,'White offers the c-pawn to influence the center. Study how Black supports or returns the pawn and when White plays e4.'],
    [/^King's Indian Defense/,'Black allows a broad white center and prepares counterplay. Study ...e5 or ...c5 and kingside attacking plans.'],
    [/^Nimzo-Indian Defense/,'Black pins the c3 knight with ...Bb4. Study the bishop pair, doubled c-pawns and central control.'],
    [/^Queen's Indian Defense/,'Black uses ...b6 and ...Bb7 to influence the center. Study control of e4 and the long diagonal.'],
    [/^Grünfeld Defense|^Gruenfeld Defense/,'Black attacks White’s center with pieces and ...c5. Study the pressure on d4 and the long diagonal.'],
    [/^Slav Defense|^Semi-Slav Defense/,'Black supports d5 with ...c6. Study the development of the light-squared bishop and central breaks.'],
    [/^English Opening/,'White uses the c-pawn to influence d5. Study the queenside structure and possible central breaks.'],
    [/^Réti Opening|^Reti Opening/,'White develops flexibly and may contest the center from the flank. Watch for transpositions into other openings.'],
    [/^Dutch Defense/,'Black controls e4 with ...f5. Study kingside development and the risks around Black’s king.'],
    [/^Scandinavian Defense/,'Black challenges e4 immediately with ...d5. Study development while the queen may lose time.'],
    [/^Pirc Defense|^Modern Defense/,'Black develops the kingside bishop and challenges the center later. Study the timing of ...c5 or ...e5.'],
    [/^London System/,'White develops the dark-squared bishop early and builds a solid center. Study the e4 break and kingside development.']
  ];
  function idea(name){return ideas.find(([pattern])=>pattern.test(name))?.[1]||'';}
  return {key,lookup,idea};
})();
if(typeof module!=='undefined')module.exports=Opening;
