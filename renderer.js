"use strict";

// XZ 평면에서 그리기와 집기 판정에 같은 크기를 사용한다.
const gripWidth = .70;
const lidWidth = .75;
const lidDepth = .72;

// 06-viewing.pdf 12~17쪽. 면 하나를 삼각형 두 개로 바꾸고 정점 버퍼를 공유한다.
function createRenderer(canvas) {
    const gl = WebGLUtils.setupWebGL(canvas, { antialias: true, alpha: false });
    if (!gl) throw new Error("WebGL context unavailable");
    const program = initShaders(gl, "vertex-shader", "fragment-shader");
    if (!program || program === -1) throw new Error("Shader initialization failed");
    gl.useProgram(program);

    const corners = [
        [-.5,-.5,-.5], [.5,-.5,-.5], [.5,.5,-.5], [-.5,.5,-.5],
        [-.5,-.5,.5], [.5,-.5,.5], [.5,.5,.5], [-.5,.5,.5]
    ];
    // 밝기는 면마다 고정한다. 윗면, 정면, 옆면을 색 차이로 구별할 수 있다.
    const faces = [
        [[4,5,6,7], .94], [[5,1,2,6], .78], [[7,6,2,3], 1],
        [[1,0,3,2], .85], [[0,4,7,3], .87], [[0,1,5,4], .72]
    ];
    const data = [];
    for (const [face, shade] of faces) {
        for (const index of [0,1,2,0,2,3]) data.push(...corners[face[index]], shade);
    }
    // 회전체의 단면을 12방향으로 돌려 둥근 손잡이와 버튼을 한 번만 만든다.
    function revolvedMesh(profile) {
        const first = data.length / 4;
        for (let row=1; row<profile.length; row++) {
            const [r0,y0] = profile[row-1], [r1,y1] = profile[row];
            for (let i=0; i<12; i++) {
                const a=i*Math.PI/6, b=(i+1)*Math.PI/6;
                const shade = r1===0 ? 1 : .82+.10*Math.cos(a+1)+.08*y1;
                for (const [r,y,angle] of [[r0,y0,a],[r0,y0,b],[r1,y1,a],
                    [r1,y1,a],[r0,y0,b],[r1,y1,b]]) {
                    data.push(r*Math.cos(angle),y,r*Math.sin(angle),shade);
                }
            }
        }
        return {first,count:data.length/4-first};
    }
    const cube = {first:0,count:36};
    const knob = revolvedMesh([[0,-.5],[.34,-.36],[.49,-.12],[.49,.12],[.34,.36],[0,.5]]);
    const button = revolvedMesh([[.5,-.5],[.5,.5],[0,.5]]);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    for (const [attribute, size, offset] of [["aPosition",3,0], ["aShade",1,12]]) {
        const location = gl.getAttribLocation(program, attribute);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, 16, offset);
        gl.enableVertexAttribArray(location);
    }
    const matrixLocation = gl.getUniformLocation(program, "uMatrix");
    const colorLocation = gl.getUniformLocation(program, "uColor");
    const aspect = canvas.width / canvas.height;
    const view = lookAt(vec3(5.6,4.8,13), vec3(0,1,0), vec3(0,1,0));
    const projection = ortho(-3.30*aspect,3.30*aspect,-3.30,3.30,.1,50);
    const cabinetView = mult(projection, view);
    const overhead = lookAt(vec3(0,10,0),vec3(0,0,0),vec3(0,0,-1));
    const aimingView = mult(ortho(-3.0*aspect,3.0*aspect,-3.0,3.0,.1,50),overhead);
    let projectionView = cabinetView;
    const colors = new Map();

    function rgba(hex) {
        if (!colors.has(hex)) {
            const rgb = [0,2,4].map(index => parseInt(hex.slice(index,index+2),16)/255);
            colors.set(hex, rgb);
        }
        return colors.get(hex);
    }

    function drawMesh(mesh,model,color,alpha = 1) {
        gl.uniformMatrix4fv(matrixLocation, false, flatten(mult(projectionView, model)));
        gl.uniform4fv(colorLocation, [...rgba(color),alpha]);
        gl.drawArrays(gl.TRIANGLES, mesh.first, mesh.count);
    }

    function box(x,y,z,width,height,depth,color,alpha = 1) {
        // 05-transformation.pdf 40~42, 55~58쪽. 크기를 먼저 바꾸고 물체를 옮긴다.
        const model = mult(translate(x,y,z), scalem(width,height,depth));
        drawMesh(cube,model,color,alpha);
    }

    function drawSolid(mesh,x,y,z,w,h,d,color) {
        drawMesh(mesh,mult(translate(x,y,z),scalem(w,h,d)),color);
    }

    const cream = "fff1d5";
    const metal = "aba9a5";

    function cabinet(topView) {
        // 상판의 네 조각 사이가 투입구다. 그 아래를 비워 수령칸까지 이어 준다.
        box(0,-.08,-.52,5.30,.16,3.08,cream);
        box(-2.57,-.08,1.50,.16,.16,.96,cream);
        box(.57,-.08,1.50,4.16,.16,.96,cream);
        box(0,-.08,2.02,5.30,.16,.08,cream);

        // 전면 왼쪽의 개구부에는 뒤판과 바닥만 두고, 오른쪽은 크림색 몸체로 막는다.
        box(0,-.65,-.55,5.30,.99,3.02,cream);
        box(-1.58,-.65,.98,1.98,.99,.07,"705f53");
        box(-2.56,-.65,1.51,.18,.99,1.10,cream);
        box(1.03,-.65,1.51,3.24,.99,1.10,cream);
        box(0,-1.18,0,5.30,.12,4.12,cream);
        box(-1.53,-1.10,1.58,1.86,.06,1.10,"796f62");
        box(-1.53,-1.045,2.10,1.86,.08,.09,"958a77");

        for (const x of [-2.55,2.55]) {
            for (const z of [-1.96,1.96]) box(x,1.55,z,.14,3.10,.14,cream);
        }
        if (!topView) box(0,3.24,0,5.48,.32,4.24,"ff987c");

        // 몸체 밖으로 돌출된 조작판에 조이스틱과 집기 버튼을 올린다.
        box(1.22,-.30,2.42,2.16,.14,.88,cream);
        box(.79,-.194,2.47,.42,.075,.34,"53504e");
        box(.79,-.055,2.47,.075,.23,.075,"575350");
        drawSolid(knob,.79,.115,2.47,.30,.30,.30,"ed6459");
        drawSolid(button,1.72,-.175,2.47,.38,.11,.38,"ffd34c");
    }

    function gift(prize,x,y,z) {
        box(x,y+.32,z,lidWidth,.64,lidDepth,prize.color);
    }

    const openAngle = 46;   // 집게가 열렸을 때 수직선과 이루는 각도
    const gripAngle = 17;   // 상자를 잡을 때의 각도
    function claw({ x,y,z,openness }) {
        box(x,2.96,0,.16,.12,3.84,metal);
        box(x,2.89,z,.42,.20,.34,"918f8b");
        box(x,(y+2.89)/2,z,.047,2.89-y,.047,"89847c");
        box(x,y,z,.46,.19,.32,metal);
        const head = translate(x,y,z);
        const angle = gripAngle + (openAngle - gripAngle) * openness;
        for (const side of [-1,1]) {
            // 12장 로봇 팔처럼 연결점에서 회전하고, 발끝도 같은 회전을 따르게 한다.
            const pivot = mult(head,translate(side*.20,-.06,0));
            const joint = mult(pivot,rotateZ(side*angle));
            const finger = mult(joint,translate(0,-.245,0));
            const tip = mult(joint,translate(-side*.045,-.49,0));
            drawMesh(cube,mult(finger,scalem(.095,.49,.15)),metal);
            drawMesh(cube,mult(tip,scalem(.18,.085,.15)),"95928c");
        }
    }

    function aimMarker(x,z,y) {
        for (const side of [-1,1]) {
            box(x+side*gripWidth/2,y,z,.021,.018,gripWidth,"a47749");
            box(x,y,z+side*gripWidth/2,gripWidth,.018,.020,"a47749");
        }
    }

    return function render(state) {
        projectionView = state.topView ? aimingView : cabinetView;
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clearColor(.992,.968,.927,1);
        gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        cabinet(state.topView);
        aimMarker(state.x,state.z,state.topView ? 3 : .015);
        for (const prize of state.prizes) {
            if (prize.delivered && prize !== state.trayPrize) continue;
            if (prize === state.held) gift(prize,state.x+state.gripOffsetX,state.y-.89,state.z+state.gripOffsetZ);
            else gift(prize,prize.x,prize.y,prize.z);
        }
        if (state.topView) {
            // 레일과 집게 대신 실제 집게 중심을 표시해 상자와의 오차를 볼 수 있게 한다.
            box(state.x,3.0,state.z,.22,.02,.035,"59352e");
            box(state.x,3.0,state.z,.035,.02,.22,"59352e");
            return;
        }
        claw(state);
        // 10-discrete techniques 37~45쪽. 유리판을 불투명 부품 뒤에 따로 그린다.
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        box(2.55,1.55,0,.008,3.10,3.92,"f5e9cf",.045);
        box(0,1.55,1.96,5.10,3.10,.008,"fff2d2",.025);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
    };
}
