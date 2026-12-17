/**
 * Articulated Song-Dynasty Zen Practitioner Canvas Renderer (化身人物物理与仪态绘制)
 * Painterly ~1:6.5 human proportions, multi-stop silk/linen gradients,
 * depth-matched rim lighting, spring robe drape, and smooth sit/bow/walk kinematics.
 */

export const AVATAR_STYLES = {
  scholar: {
    id: 'scholar',
    name: '青衫居士',
    desc: '素雅交领竹青长衫 · 温润儒雅',
    outerLight: '#607a74',
    outerMid: '#3c504d',
    outerDark: '#202b2a',
    innerColor: '#ebe3d0',
    sashColor: '#7b5d38',
    trimColor: '#bda57b',
    hairColor: '#191716',
    shoeColor: '#25211d',
    kasaya: false,
    beads: true,
  },
  monk: {
    id: 'monk',
    name: '云水禅僧',
    desc: '古朴海青僧袍 · 赭红袈裟垂肩',
    outerLight: '#6e5e4b',
    outerMid: '#4c3f32',
    outerDark: '#2a221b',
    innerColor: '#ded5c4',
    sashColor: '#8d5129',
    trimColor: '#9e442c',
    kasayaLight: '#b95c35',
    kasayaDark: '#75311a',
    hairColor: null,
    shoeColor: '#26211c',
    kasaya: true,
    beads: true,
  },
  maiden: {
    id: 'maiden',
    name: '素衣女修',
    desc: '月白宋制长褙子 · 黛色垂鬟木簪',
    outerLight: '#cdcbc0',
    outerMid: '#989a8e',
    outerDark: '#595c54',
    innerColor: '#f2ece0',
    sashColor: '#6d7b69',
    trimColor: '#baa782',
    hairColor: '#1b1817',
    shoeColor: '#37322a',
    kasaya: false,
    beads: false,
    maidenHair: true,
  },
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function drawSkinTone(ctx, lighting, warmthBoost = 0) {
  const warm = (lighting?.warmth ?? 0.5) + warmthBoost;
  const r = Math.min(242, Math.round(216 + warm * 14));
  const g = Math.min(220, Math.round(184 + warm * 8));
  const b = Math.min(200, Math.round(156 - warm * 6));
  return `rgb(${r}, ${g}, ${b})`;
}

export function drawPractitioner(ctx, params) {
  const {
    x,
    y,
    scale = 1,
    style = 'scholar',
    name = '',
    facing = 'right',
    dirX = 1,
    state = 'idle',
    walkPhase = 0,
    moveSpeed = 0,
    sitProgress = 0,
    bowProgress = 0,
    actionPhase = 0,
    breathScale = 0,
    clothLagX = 0,
    clothLagY = 0,
    lighting = {},
    timeSec = 0,
  } = params;

  const palette = AVATAR_STYLES[style] || AVATAR_STYLES.scholar;
  const sitE = easeInOutCubic(clamp01(sitProgress));
  const bowE = easeInOutCubic(clamp01(bowProgress));
  const walkAmp = clamp01(moveSpeed) * (1 - sitE);

  const isBack = facing === 'back';
  const isFront = facing === 'front';
  const isSide = !isBack && !isFront;
  const flip = facing === 'left' || (isSide && dirX < -0.05) ? -1 : 1;

  const skinColor = drawSkinTone(ctx, lighting);
  const rimStroke = lighting?.rim || 'rgba(255, 224, 170, 0.58)';
  const shadowAlpha = lighting?.shadowAlpha ?? 0.38;
  const rimDir = lighting?.rimDir ?? 0;

  // Vertical gait bounce & seated drop
  const bobY = -Math.abs(Math.sin(walkPhase)) * 2.6 * walkAmp;
  const sitDrop = sitE * 46;
  const breathLift = (state === 'meditating' ? 1 : 0.35) * breathScale * 1.4;
  const lungeShift =
    state === 'striking_bell' ? Math.sin(actionPhase * Math.PI) * 9 : 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // 1. Grounded two-tier contact + directional cast shadow
  ctx.save();
  const shadowW = 19 + sitE * 13;
  const shadowH = 6.5 + sitE * 3.5;
  const castOffsetX = rimDir === 1 ? -4 : rimDir === -1 ? 0 : 2;
  const castGrad = ctx.createRadialGradient(castOffsetX, 1, 2, castOffsetX, 1, shadowW * 1.45);
  castGrad.addColorStop(0, `rgba(10, 8, 6, ${(shadowAlpha + 0.14).toFixed(2)})`);
  castGrad.addColorStop(0.55, `rgba(12, 10, 8, ${(shadowAlpha * 0.55).toFixed(2)})`);
  castGrad.addColorStop(1, 'rgba(12, 10, 8, 0)');
  ctx.fillStyle = castGrad;
  ctx.beginPath();
  ctx.ellipse(castOffsetX, 2, shadowW * 1.38, shadowH * 1.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Apply facing flip ONLY on side orientation for natural profile shading
  ctx.save();
  if (isSide) {
    ctx.scale(flip, 1);
  }

  // Lag damping clamped softly for robe folds
  const lagX = (isSide ? clothLagX * flip : clothLagX) * (1 - sitE * 0.75);
  const lagY = clothLagY * (1 - sitE * 0.75);

  // 2. Standing / Walking Shoes & Flowing Lower Skirt (fades cleanly into seated lotus)
  if (sitE < 0.96) {
    const legAlpha = 1 - clamp01((sitE - 0.55) / 0.41);
    ctx.save();
    ctx.globalAlpha = legAlpha;

    const stride = Math.sin(walkPhase) * 11 * walkAmp;
    const liftL = Math.max(0, Math.cos(walkPhase)) * 5.2 * walkAmp;
    const liftR = Math.max(0, -Math.cos(walkPhase)) * 5.2 * walkAmp;

    // Cloth-shod feet (远/近脚层次)
    if (isSide) {
      // Far shoe
      ctx.fillStyle = palette.shoeColor;
      ctx.beginPath();
      ctx.ellipse(-stride - 1, -2 - liftR, 6.2, 3.2, -0.05, 0, Math.PI * 2);
      ctx.fill();
      // Near shoe
      ctx.beginPath();
      ctx.ellipse(stride + 2, -1 - liftL, 6.8, 3.5, 0.05, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = palette.shoeColor;
      ctx.beginPath();
      ctx.ellipse(-6, -2 - liftL + stride * 0.2, 4.6, 3.2, 0, 0, Math.PI * 2);
      ctx.ellipse(6, -2 - liftR - stride * 0.2, 4.6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draped Song-Dynasty Lower Robe Skirt (长袍下摆)
    const waistY = -56 + bobY + sitDrop * 0.72;
    const hemY = -5 + bobY * 0.4 + sitDrop * 0.15;
    const hemHalfW = (isSide ? 14 : 16) + walkAmp * 4 + sitE * 8;

    const skirtGrad = ctx.createLinearGradient(-hemHalfW, waistY, hemHalfW, hemY);
    skirtGrad.addColorStop(0, palette.outerLight);
    skirtGrad.addColorStop(0.55, palette.outerMid);
    skirtGrad.addColorStop(1, palette.outerDark);

    ctx.fillStyle = skirtGrad;
    ctx.beginPath();
    ctx.moveTo(isSide ? -9 : -11, waistY);
    ctx.lineTo(isSide ? 10 : 11, waistY);
    ctx.quadraticCurveTo(
      hemHalfW + lagX * 0.7,
      (waistY + hemY) * 0.52,
      hemHalfW + lagX - stride * 0.15,
      hemY + lagY * 0.3
    );
    ctx.quadraticCurveTo(
      lagX * 0.4,
      hemY + 4,
      -hemHalfW + lagX + stride * 0.15,
      hemY + lagY * 0.3
    );
    ctx.quadraticCurveTo(
      -hemHalfW + lagX * 0.5,
      (waistY + hemY) * 0.52,
      isSide ? -9 : -11,
      waistY
    );
    ctx.closePath();
    ctx.fill();

    // Subtle vertical pleat folds
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.13)';
    ctx.lineWidth = 1;
    [-0.45, 0.08, 0.48].forEach((frac) => {
      ctx.beginPath();
      ctx.moveTo(frac * 10, waistY + 4);
      ctx.quadraticCurveTo(
        frac * hemHalfW + lagX * 0.4,
        (waistY + hemY) * 0.55,
        frac * (hemHalfW - 2) + lagX * 0.8,
        hemY - 1
      );
      ctx.stroke();
    });

    ctx.restore();
  }

  // 3. Crossed-Leg Lotus Base (结跏趺坐盘膝下身, smoothly fades/expands in as sitE -> 1)
  if (sitE > 0.05) {
    const lotusAlpha = clamp01((sitE - 0.05) / 0.45);
    const spread = 14 + sitE * 17;
    const kneeH = 6 + sitE * 8;
    ctx.save();
    ctx.globalAlpha = lotusAlpha;

    const lapGrad = ctx.createLinearGradient(0, -18, 0, 4);
    lapGrad.addColorStop(0, palette.outerLight);
    lapGrad.addColorStop(0.5, palette.outerMid);
    lapGrad.addColorStop(1, palette.outerDark);

    ctx.fillStyle = lapGrad;
    ctx.beginPath();
    ctx.moveTo(-12, -16 * sitE - 4 * (1 - sitE));
    ctx.quadraticCurveTo(-spread * 1.08, -kneeH, -spread, 0);
    ctx.quadraticCurveTo(0, 7, spread, 0);
    ctx.quadraticCurveTo(spread * 1.08, -kneeH, 12, -16 * sitE - 4 * (1 - sitE));
    ctx.closePath();
    ctx.fill();

    // Draped knee cross-fold shading
    ctx.strokeStyle = 'rgba(18, 14, 10, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-spread * 0.65, -2);
    ctx.quadraticCurveTo(-2, -10, spread * 0.55, -2);
    ctx.stroke();

    // Rim highlight on knees
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-spread * 0.86, -4);
    ctx.quadraticCurveTo(-spread * 0.55, -kneeH - 1, -13, -15 * sitE);
    ctx.moveTo(13, -15 * sitE);
    ctx.quadraticCurveTo(spread * 0.55, -kneeH - 1, spread * 0.86, -4);
    ctx.stroke();

    // Soles/folded robe trim tucked serenely when facing front or back
    if (isFront) {
      ctx.fillStyle = palette.trimColor;
      ctx.globalAlpha = lotusAlpha * 0.4;
      ctx.beginPath();
      ctx.ellipse(-6, 1, 5, 2.2, 0.18, 0, Math.PI * 2);
      ctx.ellipse(6, 1, 5, 2.2, -0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Articulated Upper Torso, Collar, Sash/Kasaya, Wide Sleeves & Mudra Hands
  const hipAnchorY = -56 + bobY + sitDrop;
  ctx.save();
  ctx.translate(lungeShift * 0.45, hipAnchorY);

  // Spine lean during bow or bell push
  const bowAngle =
    state === 'bowing'
      ? bowE * (isSide ? 0.34 : 0.16)
      : state === 'striking_bell'
        ? Math.sin(actionPhase * Math.PI) * 0.18
        : walkAmp * 0.035;
  ctx.rotate(bowAngle);

  const shoulderY = -40 + breathLift * 0.5;
  const shoulderW = isSide ? 11.5 : 15.5 + breathScale * 0.45;
  const waistW = isSide ? 9.5 : 11.5;

  // Torso tunic gradient
  const torsoGrad = ctx.createLinearGradient(-shoulderW, shoulderY, shoulderW, 4);
  torsoGrad.addColorStop(0, palette.outerLight);
  torsoGrad.addColorStop(0.55, palette.outerMid);
  torsoGrad.addColorStop(1, palette.outerDark);

  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(-waistW, 2);
  ctx.lineTo(-shoulderW, shoulderY + 4);
  ctx.quadraticCurveTo(0, shoulderY - 3, shoulderW, shoulderY + 4);
  ctx.lineTo(waistW, 2);
  ctx.closePath();
  ctx.fill();

  // Inner white/ivory collar lapel (交领右衽)
  if (!isBack) {
    ctx.fillStyle = palette.innerColor;
    ctx.beginPath();
    if (isFront) {
      ctx.moveTo(-5.5, shoulderY + 2);
      ctx.lineTo(0, shoulderY + 13);
      ctx.lineTo(5.5, shoulderY + 2);
      ctx.lineTo(3, shoulderY);
      ctx.lineTo(0, shoulderY + 8);
      ctx.lineTo(-3, shoulderY);
    } else {
      ctx.moveTo(1, shoulderY + 2);
      ctx.lineTo(7, shoulderY + 11);
      ctx.lineTo(4.5, shoulderY + 1);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Waist Sash (丝绦腰带)
  ctx.fillStyle = palette.sashColor;
  ctx.fillRect(-waistW - 0.5, -4, (waistW + 0.5) * 2, 5.2);

  // Monastic Kasaya Draped Across Left Shoulder (云水禅僧 袈裟)
  if (palette.kasaya) {
    const kasGrad = ctx.createLinearGradient(-shoulderW, shoulderY, waistW, 0);
    kasGrad.addColorStop(0, palette.kasayaLight);
    kasGrad.addColorStop(1, palette.kasayaDark);
    ctx.fillStyle = kasGrad;
    ctx.beginPath();
    ctx.moveTo(-shoulderW + 1, shoulderY + 3);
    ctx.lineTo(-3, shoulderY + 2);
    ctx.quadraticCurveTo(4, -20, waistW + 1, -2);
    ctx.lineTo(waistW - 5, 2);
    ctx.quadraticCurveTo(-4, -14, -shoulderW, shoulderY + 14);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle ambient warmth wash across garment
  if (lighting?.ambient) {
    ctx.fillStyle = lighting.ambient;
    ctx.beginPath();
    ctx.moveTo(-waistW, 2);
    ctx.lineTo(-shoulderW, shoulderY + 4);
    ctx.quadraticCurveTo(0, shoulderY - 3, shoulderW, shoulderY + 4);
    ctx.lineTo(waistW, 2);
    ctx.closePath();
    ctx.fill();
  }

  // Shoulder rim light (key architectural grounding)
  ctx.strokeStyle = rimStroke;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-shoulderW + 1, shoulderY + 5);
  ctx.quadraticCurveTo(0, shoulderY - 2.5, shoulderW - 1, shoulderY + 5);
  ctx.stroke();

  // Wide Song-Dynasty Sleeves & Hands (walking swing / Anjali bow + incense / Dhyana meditation mudra)
  const armSwing = Math.sin(walkPhase) * 9 * walkAmp;
  const bellPush = state === 'striking_bell' ? Math.sin(actionPhase * Math.PI) * 16 : 0;

  if (sitE > 0.35) {
    // Draped arms curving cleanly inward to Dhyana Mudra (法界定印)
    const mudraY = shoulderY + 28 + breathLift * 0.4;
    ctx.fillStyle = palette.outerMid;
    if (isSide) {
      ctx.beginPath();
      ctx.moveTo(-3, shoulderY + 7);
      ctx.quadraticCurveTo(-6, shoulderY + 26, 10, mudraY + 2);
      ctx.lineTo(13, mudraY - 5);
      ctx.quadraticCurveTo(2, shoulderY + 18, 5, shoulderY + 7);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.ellipse(12, mudraY - 1, 3.8, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      [-1, 1].forEach((side) => {
        ctx.fillStyle = side === -1 ? palette.outerLight : palette.outerMid;
        ctx.beginPath();
        ctx.moveTo(side * (shoulderW - 1), shoulderY + 5);
        ctx.quadraticCurveTo(side * (shoulderW + 5), shoulderY + 24, side * 4, mudraY + 4);
        ctx.lineTo(side * 2, mudraY - 4);
        ctx.quadraticCurveTo(side * (shoulderW - 2), shoulderY + 18, side * (shoulderW - 6), shoulderY + 7);
        ctx.closePath();
        ctx.fill();
      });
      if (isFront) {
        // Serene folded mudra palms & wooden beads
        ctx.fillStyle = skinColor;
        ctx.beginPath();
        ctx.ellipse(0, mudraY, 5.5, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        if (palette.beads) {
          ctx.strokeStyle = '#3b2414';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, mudraY + 2, 4.5, 0, Math.PI);
          ctx.stroke();
        }
      }
    }
  } else if (bowE > 0.1 || state === 'bowing' || state === 'releasing_lantern' || state === 'chanting') {
    // Anjali mudra / Reverent prayer hands holding 3 glowing incense sticks when bowing
    const raise = Math.max(bowE, state === 'bowing' ? 1 : 0.75);
    const handX = isSide ? 13 : 0;
    const handY = shoulderY + 14 - raise * 4;

    ctx.fillStyle = palette.outerLight;
    if (isSide) {
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY + 6);
      ctx.quadraticCurveTo(2, shoulderY + 22, handX - 1, handY + 5);
      ctx.lineTo(handX + 2, handY - 3);
      ctx.quadraticCurveTo(6, shoulderY + 12, 4, shoulderY + 5);
      ctx.closePath();
      ctx.fill();
    } else {
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(side * (shoulderW - 1), shoulderY + 6);
        ctx.quadraticCurveTo(side * (shoulderW + 4), shoulderY + 18, side * 3, handY + 4);
        ctx.lineTo(side * 2, handY - 3);
        ctx.closePath();
        ctx.fill();
      });
    }

    // Incense sticks glowing gently during bowing/offering
    if (bowE > 0.05 || state === 'bowing') {
      ctx.strokeStyle = '#b48a52';
      ctx.lineWidth = 1.2;
      [-2, 0, 2].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(handX + ox * 0.6, handY - 2);
        ctx.lineTo(handX + ox * 1.1 + (isSide ? 6 : 0), handY - 19);
        ctx.stroke();

        ctx.fillStyle = '#ff6b35';
        ctx.beginPath();
        ctx.arc(handX + ox * 1.1 + (isSide ? 6 : 0), handY - 19, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.ellipse(handX, handY, 3.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Natural walking/standing draped sleeves
    if (isSide) {
      // Far arm behind
      ctx.fillStyle = palette.outerDark;
      ctx.beginPath();
      ctx.moveTo(0, shoulderY + 5);
      ctx.lineTo(-armSwing * 0.8 + bellPush * 0.6, shoulderY + 28);
      ctx.lineTo(-armSwing * 0.8 + 6 + bellPush * 0.6, shoulderY + 27);
      ctx.lineTo(5, shoulderY + 6);
      ctx.closePath();
      ctx.fill();

      // Near sleeve (graceful Song wide sleeve curve)
      ctx.fillStyle = palette.outerLight;
      ctx.beginPath();
      ctx.moveTo(-4, shoulderY + 6);
      ctx.quadraticCurveTo(-8 + armSwing * 0.5, shoulderY + 20, armSwing + bellPush - 3, shoulderY + 30);
      ctx.lineTo(armSwing + bellPush + 6, shoulderY + 27);
      ctx.quadraticCurveTo(5 + armSwing * 0.4, shoulderY + 14, 4, shoulderY + 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.ellipse(armSwing + bellPush + 2, shoulderY + 30, 2.8, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      [-1, 1].forEach((side) => {
        const sw = side === -1 ? armSwing : -armSwing;
        ctx.fillStyle = side === -1 ? palette.outerLight : palette.outerMid;
        ctx.beginPath();
        ctx.moveTo(side * (shoulderW - 1), shoulderY + 5);
        ctx.quadraticCurveTo(
          side * (shoulderW + 5),
          shoulderY + 20,
          side * (shoulderW - 2) + sw * 0.25,
          shoulderY + 30
        );
        ctx.lineTo(side * (shoulderW - 7), shoulderY + 29);
        ctx.lineTo(side * (shoulderW - 6), shoulderY + 7);
        ctx.closePath();
        ctx.fill();

        if (isFront) {
          ctx.fillStyle = skinColor;
          ctx.beginPath();
          ctx.arc(side * (shoulderW - 4.5) + sw * 0.15, shoulderY + 30, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  }

  // 5. Refined Head, Neck, Hair Bun / Shaved Crown & Serene Expression
  ctx.save();
  ctx.translate(isSide ? 1 : 0, shoulderY - 3);
  const headTilt =
    state === 'meditating'
      ? 0.04
      : state === 'bowing'
        ? bowE * 0.2
        : 0;
  ctx.rotate(headTilt);

  // Subtle neck
  ctx.fillStyle = skinColor;
  ctx.fillRect(-3.6, -6, 7.2, 8);

  // Natural oval head (~16w x 21h at 1.0 scale -> 1:6.5 overall height!)
  const headR_X = 7.8;
  const headR_Y = 10.2;
  const headCY = -15.5;

  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.ellipse(0, headCY, headR_X, headR_Y, 0, 0, Math.PI * 2);
  ctx.fill();

  if (palette.hairColor) {
    ctx.fillStyle = palette.hairColor;
    if (isBack) {
      // Back of head full dark hair + authentic Song-Dynasty topknot / low chignon
      ctx.beginPath();
      ctx.ellipse(0, headCY - 0.5, headR_X + 0.5, headR_Y + 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      if (palette.maidenHair) {
        // Low chignon bun + sandalwood hairpin
        ctx.beginPath();
        ctx.ellipse(0, headCY + 3.5, 5.2, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c59f67';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-8, headCY + 2.5);
        ctx.lineTo(8, headCY + 4.5);
        ctx.stroke();
      } else {
        // Scholar crown topknot
        ctx.beginPath();
        ctx.ellipse(0, headCY - 10.8, 3.8, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b99c6b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-6, headCY - 10.5);
        ctx.lineTo(6, headCY - 10.5);
        ctx.stroke();
      }
    } else if (isFront) {
      // Front hairline curve + crown topknot
      ctx.beginPath();
      ctx.arc(0, headCY - 2, headR_X + 0.4, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, headCY - 11.2, 3.8, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Side profile hair & back bun
      ctx.beginPath();
      ctx.arc(-0.8, headCY - 1.5, headR_X + 0.5, Math.PI * 0.65, Math.PI * 1.92);
      ctx.closePath();
      ctx.fill();
      if (palette.maidenHair) {
        ctx.beginPath();
        ctx.ellipse(-7.8, headCY + 2.5, 3.8, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c59f67';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-10.5, headCY - 1);
        ctx.lineTo(-4.5, headCY + 6);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(-2.5, headCY - 11, 3.6, 3, -0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (isSide || isFront || isBack) {
    // Shaved monk crown gentle specular rim
    ctx.fillStyle = 'rgba(255, 244, 224, 0.22)';
    ctx.beginPath();
    ctx.ellipse(-1.5, headCY - 5.5, 3.4, 2, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle serene facial features (closed peaceful eyes during meditation/bowing)
  if (!isBack) {
    const eyeCalm = state === 'meditating' || state === 'bowing' || Math.sin(timeSec * 0.55) > 0.98;
    ctx.strokeStyle = 'rgba(42, 30, 22, 0.72)';
    ctx.lineWidth = 1;
    if (isFront) {
      [-2.8, 2.8].forEach((ex) => {
        ctx.beginPath();
        if (eyeCalm) {
          ctx.arc(ex, headCY + 0.4, 1.5, 0.1 * Math.PI, 0.9 * Math.PI);
        } else {
          ctx.moveTo(ex - 1.3, headCY);
          ctx.lineTo(ex + 1.3, headCY);
        }
        ctx.stroke();
      });
    } else {
      // Three-quarter profile eye
      ctx.beginPath();
      if (eyeCalm) {
        ctx.arc(3.8, headCY + 0.4, 1.5, 0.1 * Math.PI, 0.9 * Math.PI);
      } else {
        ctx.moveTo(2.4, headCY);
        ctx.lineTo(4.9, headCY);
      }
      ctx.stroke();
    }
  }

  // Rim highlight along head crown
  ctx.strokeStyle = rimStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, headCY, headR_X, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  ctx.restore(); // head
  ctx.restore(); // torso
  ctx.restore(); // facing flip

  // 6. Subtle Diegetic Name Tag above crown (calmer & dimmer when meditating)
  if (name) {
    const tagY = (-146 + sitDrop * 0.85) * 1;
    const tagAlpha = state === 'meditating' ? 0.52 : 0.82;
    ctx.save();
    ctx.globalAlpha = tagAlpha;
    ctx.font = '500 11px "Noto Serif SC", serif';
    const textW = ctx.measureText(name).width;
    const padX = 8;
    const pillW = textW + padX * 2;
    ctx.fillStyle = 'rgba(18, 14, 10, 0.62)';
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, tagY - 10, pillW, 18, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 182, 110, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.fillStyle = '#f3e7cf';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 0, tagY - 0.5);
    ctx.restore();
  }

  ctx.restore();
}
