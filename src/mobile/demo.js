// Shared by both mobile entry points. Never replace an existing program.
const MobileDemo = (() => {
  const RC = RobotCtrl, s = RC.state;
  function program(name, description = '') {
    const ts = RC.stamp();
    return { name, c: description, lines: [], points: {},
      attr: { created: ts, modified: ts, protect: false, ignorePause: false, src: '' } };
  }
  function addJoint(prog, joints, pct) {
    let id = 1;
    while (prog.points[id]) ++id;
    prog.points[id] = { rep: 'J', c: '', uf: s.uframe, ut: s.utool, j: joints.slice() };
    prog.lines.push({ t: 'MOVE', mt: 'J', pos: { k: 'P', i:id }, spd:{ k:'C', v:pct }, unit:'%', term:{ k:'FINE' }, opts:[] });
    prog.attr.modified = RC.stamp();
    return id;
  }
  function loadExample() {
    // Never reset the user's cell or overwrite an existing program.
    let name = 'DEMO_01', n = 1;
    while (RC.programs[name]) name = 'DEMO_' + String(++n).padStart(2,'0');
    const p = program(name, 'Motion study');
    const home = Kinematics.getModel().homeJoints;
    for (const delta of [
      [22,-9,-5,0,8,15], [25,5,11,18,9,-15], [-20,2,6,-16,0,12],
      [-18,-8,-2,0,4,0], [0,0,0,0,0,0]
    ]) addJoint(p, home.map((v,i) => v + delta[i]), 12);
    RC.programs[name] = p;
    App.selectProgram(name);
    RC.save();
  }

  return { program, addJoint, loadExample };
})();
