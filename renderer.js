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
    const view = lookAt(vec3(7.1,4.2,10.1), vec3(0,1,0), vec3(0,1,0));
    const projection = ortho(-3.75*aspect,3.75*aspect,-3.75,3.75,.1,50);
    const cabinetView = mult(projection, view);
    const overhead = lookAt(vec3(0,10,0),vec3(0,0,0),vec3(0,0,-1));
    const aimingView = mult(ortho(-2.85*aspect,2.85*aspect,-2.85,2.85,.1,50),overhead);
    let projectionView = cabinetView;
    const colors = new Map();

    function rgba(hex) {
        if (!colors.has(hex)) {
            const rgb = [0,2,4].map(index => parseInt(hex.slice(index,index+2),16)/255);
            colors.set(hex, rgb);
        }
        return colors.get(hex);
    }

    function drawCube(model,color,alpha = 1) {
        gl.uniformMatrix4fv(matrixLocation, false, flatten(mult(projectionView, model)));
        gl.uniform4fv(colorLocation, [...rgba(color),alpha]);
        gl.drawArrays(gl.TRIANGLES, 0, 36);
    }

    function box(x,y,z,width,height,depth,color,alpha = 1) {
        // 05-transformation.pdf 40~42, 55~58쪽. 크기를 먼저 바꾸고 물체를 옮긴다.
        const model = mult(translate(x,y,z), scalem(width,height,depth));
        drawCube(model,color,alpha);
    }

    const coral = "e69979";
    const pale = "fff0cf";
    const trim = "d27758";
    const metal = "b8b6af";

    function cabinet(topView) {
        box(0,-1.21,0,6.5,.045,5.2,"e5d2be");
        for (const x of [-2.25,2.25]) {
            for (const z of [-1.6,1.6]) box(x,-1.07,z,.36,.23,.4,"876357");
        }
        box(0,-.62,-.025,5.35,.73,4.05,coral);
        box(0,-1,0,5.46,.13,4.19,trim);
        // 바닥 네 조각이 배출 칸을 둘러싼다. 중앙은 그리지 않아 안쪽이 보인다.
        box(0,-.075,-.445,5.12,.15,3.21,pale);
        box(-2.51,-.075,1.53,.1,.15,.74,pale);
        box(.47,-.075,1.53,4.19,.15,.74,pale);
        box(-2,-.075,1.9,.84,.15,.06,pale);
        box(-2,-.245,1.53,.84,.018,.74,"67483b");
        // 조작대 앞면의 네 조각을 둘러서 실제로 파인 것처럼 배출구를 표현한다.
        box(0,-.17,2.23,4.92,.25,.65,pale);
        box(0,-.91,2.25,4.92,.17,.65,pale);
        box(-2.31,-.56,2.25,.30,.53,.65,pale);
        box(.72,-.56,2.25,3.48,.53,.65,pale);
        box(-1.54,-.55,2.13,1.23,.49,.06,"604237");
        box(-1.54,-.78,2.33,1.23,.07,.44,"a87555");
        box(.50,-.024,2.22,.40,.06,.31,"80574a");
        box(.50,.115,2.22,.065,.24,.065,"77584a");
        box(.50,.255,2.22,.21,.16,.20,"cb6758");
        box(1.12,.006,2.22,.25,.10,.22,"efbf66");
        box(1.65,.006,2.22,.25,.10,.22,"e68869");
        for (const x of [-2.5,2.5]) {
            for (const z of [-1.9,1.9]) box(x,1.61,z,.16,3.22,.16,pale);
        }
        if (topView) return;
        box(0,3.27,0,5.40,.40,4.13,coral);
        box(0,3.50,0,5.26,.09,4.01,"f6ae8e");
        box(0,3.26,2.105,2.96,.31,.13,"e3b67b");
        box(0,3.26,2.181,2.75,.22,.035,"fff0c7");
        marquee();
        box(0,3.085,-1.7,4.86,.06,.12,"f9e1b5");
    }

    const letters = ["111100100100111", "100100100100111", "010101111101101", "101101111111101"];
    function marquee() {
        // 간판 글자를 작은 막대로 그려 텍스처 없이 같은 큐브를 재사용한다.
        for (const [letterIndex, letter] of letters.entries()) {
            for (let row = 0; row < 5; row++) {
                let column = 0;
                while (column < 3) {
                    if (letter[row*3 + column] === "0") { column++; continue; }
                    const start = column;
                    while (column < 3 && letter[row*3 + column] === "1") column++;
                    box((letterIndex*4+(start+column-1)/2-7)*.048,
                        3.26+(.5-row/4)*.142,2.21,(column-start)*.049,.029,.012,"ad5941");
                }
            }
        }
    }

    function gift(prize,x,y,z) {
        // y는 상자 바닥 높이다. 리본 역시 얇은 직육면체다.
        box(x,y+.26,z,.70,.52,.67,prize.color);
        box(x,y+.49,z,lidWidth,.13,lidDepth,prize.lid);
        box(x,y+.558,z,.10,.017,.73,"ffe5ac");
        box(x,y+.559,z,.76,.02,.10,"ffe5ac");
        box(x,y+.26,z+.364,.10,.52,.014,"ffe5ac");
        box(x+.38,y+.26,z,.014,.52,.10,"ffe5ac");
    }

    const openAngle = 46;   // 집게가 열렸을 때 수직선과 이루는 각도
    const gripAngle = 17;   // 상자를 잡을 때의 각도
    function claw({ x,y,z,openness }) {
        box(x,2.96,0,.16,.12,3.84,metal);
        box(x,2.89,z,.49,.22,.41,"985b48");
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
            drawCube(mult(finger,scalem(.095,.49,.15)),metal);
            drawCube(mult(tip,scalem(.18,.085,.15)),"a09b8e");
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
        gl.clearColor(.967,.928,.871,1);
        gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        cabinet(state.topView);
        aimMarker(state.x,state.z,state.topView ? 3 : .015);
        for (const prize of state.prizes) {
            if (prize.delivered) continue;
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
        box(2.52,1.57,0,.008,3,3.8,"b6d9d2",.12);
        box(0,1.57,1.94,5,.95*3.2,.008,"fff2d2",.055);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
    };
}
