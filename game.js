"use strict";

(() => {
    const canvas = document.querySelector("#scene");
    const action = document.querySelector("#act");
    const resetButton = document.querySelector("#reset");
    const viewButton = document.querySelector("#view");
    const score = document.querySelector("#score");
    const status = document.querySelector("#status");
    const percent = new Intl.NumberFormat("ko-KR", { style:"percent", maximumFractionDigits:1 });
    const arrows = [...document.querySelectorAll("[data-key]")];
    const directions = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] };
    const columns = [-2,-1,0,1,2];
    const rows = [-1.5,-.5,.5,1.5];
    const chute = { x:-2, z:1.5 };
    const raised = 1.97;
    const gripHeight = .89;
    const moveSpeed = 1.8; // XZ 평면에서 초당 이동 거리
    const inputs = new Map();
    let lastMoveTime = performance.now();
    const prizeSetup = [
        { name:"빨간 상자", x:-1,z:-.5, color:"ef8c84" },
        { name:"파란 상자", x:2,z:-.5, color:"79b8e1" },
        { name:"노란 상자", x:1,z:.5, color:"f9ca50" }
    ];
    let render;
    let game;
    try {
        render = createRenderer(canvas);
    } catch (error) {
        console.error(error);
        document.querySelector("#webgl-error").hidden = false;
        for (const button of [...arrows, action, resetButton, viewButton]) button.disabled = true;
        return;
    }

    function updateControls(message) {
        const locked = game.motion !== null || game.points === prizeSetup.length;
        for (const button of arrows) button.disabled = locked;
        action.disabled = locked;
        score.value = game.points;
        if (message) status.textContent = game.aimResult ? message + " · " + game.aimResult : message;
    }
    function reset() {
        inputs.clear();
        lastMoveTime = performance.now();
        game = {
            x:chute.x, y:raised, z:chute.z, topView:false, held:null, openness:1,
            points:0, aimResult:"", motion:null, gripOffsetX:0, gripOffsetZ:0, trayPrize:null,
            prizes:prizeSetup.map(prize => ({ ...prize, y:0, delivered:false }))
        };
        viewButton.setAttribute("aria-pressed","false");
        updateControls("방향키를 누르고 있다가 상자 위에서 떼세요. Space로 집고 V로 시점을 바꿔요.");
    }
    function advanceMovement() {
        const now = performance.now();
        const dt = (now-lastMoveTime)/1000;
        lastMoveTime = now;
        if (!inputs.size || action.disabled) return;
        let dx = 0, dz = 0;
        for (const key of new Set(inputs.values())) {
            dx += directions[key][0];
            dz += directions[key][1];
        }
        const step = moveSpeed*dt / (Math.hypot(dx,dz) || 1);
        game.x = Math.max(columns[0],Math.min(columns.at(-1),game.x+dx*step));
        game.z = Math.max(rows[0],Math.min(rows.at(-1),game.z+dz*step));
    }
    function startMove(source,key) {
        if (action.disabled || inputs.has(source)) return;
        advanceMovement();
        inputs.set(source,key);
    }
    function stopMove(source) {
        advanceMovement();
        inputs.delete(source);
    }
    function toggleView() {
        game.topView = !game.topView;
        viewButton.setAttribute("aria-pressed",String(game.topView));
    }
    function animateTo({ x = game.x, y = game.y, z = game.z, openness = game.openness }, duration, onArrival, onStep) {
        game.motion = {
            from:{ x:game.x, y:game.y, z:game.z, openness:game.openness }, to:{ x,y,z,openness },
            elapsed:0, duration, onArrival, onStep
        };
        updateControls();
    }
    function nearbyLanding() {
        const empty = [];
        for (const x of columns) {
            for (const z of rows) {
                // 원래 칸과 다른 상품, 배출구를 피해 낙하 지점과 가까운 빈 칸을 찾는다.
                if (x === chute.x && z === chute.z) continue;
                if (game.prizes.some(other => !other.delivered && other.x === x && other.z === z)) continue;
                empty.push({ x,z, distance:Math.hypot(x-game.x,z-game.z) });
            }
        }
        empty.sort((a,b) => a.distance-b.distance);
        const nearby = empty.filter(cell => cell.distance <= empty[0].distance + .35);
        return nearby[Math.floor(Math.random()*nearby.length)];
    }
    function raiseAfterMiss(message) {
        animateTo({ y:raised, openness:1 },.50,() => updateControls(message));
        updateControls(message);
    }
    function dropBox(landing, floorY, clawTarget, onLanded) {
        const prize = game.held;
        const start = { x:game.x, y:game.y-gripHeight, z:game.z };
        game.held = null;
        Object.assign(prize,start);
        // 집게와 분리된 순간의 좌표에서 시작한다. 높이는 바닥에 가까워질수록 빠르게 줄어든다.
        animateTo(clawTarget,.52,onLanded,t => {
            prize.x = start.x + (landing.x-start.x)*t;
            prize.z = start.z + (landing.z-start.z)*t;
            prize.y = start.y + (floorY-start.y)*t*t;
            if (t === 1) Object.assign(prize,{ x:landing.x, y:floorY, z:landing.z });
        });
    }
    function carryToChute(chance) {
        const approach = { x:game.x+(chute.x-game.x)*.72, z:game.z+(chute.z-game.z)*.72 };
        animateTo(approach,.88,() => {
            if (Math.random() < chance) {
                animateTo(chute,.40,deliver);
                return;
            }
            const landing = nearbyLanding();
            updateControls("배출구 앞에서 집게가 풀렸어요!");
            dropBox(landing,0,{ ...chute, openness:1 },() => {
                updateControls("상자가 바닥에 떨어졌어요. 떨어진 자리에서 다시 집어 보세요.");
            });
        });
        updateControls(game.held.name + "를 잡았어요. 배출구로 자동 이동 중");
    }
    function grab() {
        game.aimResult = "";
        advanceMovement();
        inputs.clear();
        animateTo({ y:gripHeight },.57,() => {
            updateControls("집게발을 닫는 중");
            animateTo({ openness:0 },.38,checkGrab);
        });
        updateControls("집게가 내려가는 중");
    }
    function overlapLength(clawCenter,lidCenter,lidSize) {
        const low = Math.max(clawCenter-gripWidth/2,lidCenter-lidSize/2);
        const high = Math.min(clawCenter+gripWidth/2,lidCenter+lidSize/2);
        return Math.max(0,high-low);
    }
    function checkGrab() {
        let prize = null;
        let coverage = 0;
        for (const item of game.prizes) {
            if (item.delivered) continue;
            const width = overlapLength(game.x,item.x,lidWidth);
            const depth = overlapLength(game.z,item.z,lidDepth);
            const fraction = width*depth/(gripWidth*gripWidth);
            if (fraction > coverage) {
                prize = item;
                coverage = fraction;
            }
        }
        // 80%를 넘긴 부분은 절반만 반영해 전체가 겹쳐도 성공률은 최대 90%다.
        const chance = coverage <= .8 ? coverage : Math.min(.9, .8 + (coverage - .8) / 2);
        game.aimResult = "겹친 면적 " + percent.format(coverage) + " · 뽑힐 확률 " + percent.format(chance);
        if (!prize) {
            raiseAfterMiss("집게 아래에 상자가 없어요. 상자 위에서 다시 시도하세요.");
            return;
        }
        game.held = prize;
        const offsetX = prize.x-game.x;
        const offsetZ = prize.z-game.z;
        game.gripOffsetX = offsetX;
        game.gripOffsetZ = offsetZ;
        animateTo({ y:raised },.56,() => carryToChute(chance),t => {
            game.gripOffsetX = offsetX*(1-t);
            game.gripOffsetZ = offsetZ*(1-t);
        });
        updateControls(coverage < .5 ? "가장자리에 걸렸어요. 상자를 들어 올리는 중" : "상자를 들어 올리는 중");
    }
    function deliver() {
        animateTo({ y:1.35 },.38,() => {
            updateControls("배출구에서 집게발을 여는 중");
            const prize = game.held;
            game.trayPrize = null;
            dropBox(chute,-1.07,{ openness:1 },() => releasePrize(prize));
        });
        updateControls("상자를 배출구에 내려놓는 중");
    }
    function releasePrize(prize) {
        prize.delivered = true;
        game.trayPrize = prize;
        game.points += 1;
        animateTo({ y:raised },.55,() => {
            updateControls(game.points === prizeSetup.length
                ? "상자 세 개를 모두 뽑았어요!"
                : prize.name + " 배출 성공. 점수 1점 추가!");
        },t => {
            // 투입구 아래에 떨어진 상자가 전면 수령칸으로 미끄러져 나온다.
            prize.x = chute.x + .42*t;
            prize.z = chute.z + .49*t;
        });
        updateControls("배출 성공. 집게가 올라오는 중");
    }
    function act() {
        if (action.disabled) return;
        grab();
    }

    for (const button of arrows) {
        button.addEventListener("pointerdown", event => {
            if (event.button !== 0) return;
            event.preventDefault();
            button.setPointerCapture(event.pointerId);
            startMove(event.pointerId,button.dataset.key);
        });
        for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
            button.addEventListener(type,event => stopMove(event.pointerId));
        }
        // 키보드나 보조기기로 방향 버튼을 활성화하면 짧게 한 번 움직인다.
        button.addEventListener("click",event => {
            if (event.detail !== 0 || action.disabled) return;
            const [dx,dz] = directions[button.dataset.key];
            game.x = Math.max(columns[0],Math.min(columns.at(-1),game.x+.12*dx));
            game.z = Math.max(rows[0],Math.min(rows.at(-1),game.z+.12*dz));
        });
    }
    action.addEventListener("click", act);
    resetButton.addEventListener("click", reset);
    viewButton.addEventListener("click",event => {
        toggleView();
        if (event.detail > 0) canvas.focus({preventScroll:true});
    });
    resetButton.addEventListener("click",event => {
        if (event.detail > 0) canvas.focus({preventScroll:true});
    });
    window.addEventListener("keyup",event => stopMove(event.key));
    window.addEventListener("blur",() => inputs.clear());
    document.addEventListener("visibilitychange",() => { if (document.hidden) inputs.clear(); });
    window.addEventListener("keydown", event => {
        if (Object.hasOwn(directions,event.key)) {
            event.preventDefault();
            if (!event.repeat) startMove(event.key,event.key);
        } else if (event.code === "KeyV" && !event.ctrlKey && !event.metaKey && !event.altKey) {
            if (!event.repeat) toggleView();
        } else if (event.code === "Space" && event.target.tagName !== "BUTTON") {
            event.preventDefault();
            if (!event.repeat) act();
        }
    });

    reset();
    let previous;
    function frame(now) {
        const dt = previous === undefined ? 0 : Math.min(.05,(now-previous)/1000);
        previous = now;
        if (game.motion) {
            const motion = game.motion;
            motion.elapsed += dt;
            const t = Math.min(1,motion.elapsed/motion.duration);
            const eased = t*t*(3-2*t);
            for (const axis of ["x","y","z","openness"]) {
                game[axis] = motion.from[axis] + (motion.to[axis]-motion.from[axis])*eased;
            }
            if (motion.onStep) motion.onStep(t);
            if (t === 1) {
                game.motion = null;
                motion.onArrival();
            }
        } else {
            advanceMovement();
        }
        render(game);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
