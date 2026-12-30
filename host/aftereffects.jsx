/**
 * EditFlow — Clean, Modular After Effects ExtendScript Engine (ES3)
 * Only registered features live here. Add new modules as EF.<actionName>.
 */

$.global.EditFlow = $.global.EditFlow || {};
var EditFlow = $.global.EditFlow;

(function (EF) {
  var HOST_ID = 'AEFT';

  function parsePayload(raw) {
    if (!raw || raw === '') return {};
    try {
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (e) {
      return {};
    }
  }

  function respond(ok, action, message, data, error) {
    return JSON.stringify({
      ok: ok,
      host: HOST_ID,
      action: action,
      message: message,
      data: data || null,
      error: error || null
    });
  }

  function getActiveComp() {
    if (!app.project || !app.project.activeItem) return null;
    if (app.project.activeItem instanceof CompItem) {
      return app.project.activeItem;
    }
    return null;
  }

  function trimStr(s) {
    return String(s || '').replace(/^\s+|\s+$/g, '');
  }

  function setEase(prop, keyIndex, infl) {
    try {
      var e = new KeyframeEase(0, infl || 75);
      if (prop.propertyValueType === PropertyValueType.TwoD_SPATIAL || prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL) {
        prop.setTemporalEaseAtKey(keyIndex, [e], [e]);
      } else if (prop.value instanceof Array) {
        var arr = [];
        for (var i = 0; i < prop.value.length; i++) arr.push(e);
        prop.setTemporalEaseAtKey(keyIndex, arr, arr);
      } else {
        prop.setTemporalEaseAtKey(keyIndex, [e], [e]);
      }
    } catch (err) {}
  }

  /* ───────────────────────────────────────────────────────────────────────────
   * Core: Host Context
   * ─────────────────────────────────────────────────────────────────────────*/
  EF.getHostContext = function () {
    var comp = getActiveComp();
    return respond(true, 'getHostContext', 'Ready.', {
      host: HOST_ID,
      appVersion: app.version ? String(app.version) : '2026',
      isMock: false,
      activeCompName: comp ? comp.name : 'No active comp',
      selectedLayerCount: comp && comp.selectedLayers ? comp.selectedLayers.length : 0
    });
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 1: Text Exploder (Words / Lines / Characters)
   * Preserves exact visual layout using sourceRectAtTime measurements.
   * ─────────────────────────────────────────────────────────────────────────*/
  function getLineTokens(text, mode) {
    var tokens = [];
    var idx = 0;

    if (mode === 'words') {
      var re = /\S+/g;
      var m;
      while ((m = re.exec(text)) !== null) {
        tokens.push({ value: m[0], start: m.index, end: m.index + m[0].length });
      }
    } else if (mode === 'characters') {
      for (var c = 0; c < text.length; c++) {
        var ch = text.charAt(c);
        if (ch !== ' ' && ch !== '\t' && ch !== '\r' && ch !== '\n') {
          tokens.push({ value: ch, start: c, end: c + 1 });
        }
      }
    } else {
      var t = trimStr(text);
      if (t.length > 0) {
        tokens.push({ value: text, start: 0, end: text.length });
      }
    }

    return tokens;
  }

  EF.explodeText = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'explodeText', 'Open a composition first.');
    }

    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      return respond(false, 'explodeText', 'Select a Text layer first.');
    }

    var splitInto = p.splitInto || 'words';
    var deleteOriginal = (typeof p.deleteOriginal === 'boolean') ? p.deleteOriginal : true;
    var rtlText = Boolean(p.rtlText);
    var layerOrder = p.layerOrder || 'bottom-to-top';

    app.beginUndoGroup('EditFlow: Text Exploder');
    try {
      var sourceLayers = [];
      for (var s = 0; s < selected.length; s++) {
        if (selected[s] instanceof TextLayer) {
          sourceLayers.push(selected[s]);
        }
      }

      if (sourceLayers.length === 0) {
        return respond(false, 'explodeText', 'Selected layer is not a Text layer.');
      }

      var totalCreated = 0;
      var timeNow = comp.time;

      for (var li = 0; li < sourceLayers.length; li++) {
        var src = sourceLayers[li];
        var srcTxtProp = src.property('ADBE Text Properties').property('ADBE Text Document');
        var srcDoc = srcTxtProp.value;
        var fullText = String(srcDoc.text || '');
        if (trimStr(fullText).length === 0) continue;

        var rawLines = fullText.split(/\r\n|\r|\n/);
        var srcTr = src.property('ADBE Transform Group');
        var srcPos = srcTr.property('ADBE Position').value;
        var srcAnchor = srcTr.property('ADBE Anchor Point').value;
        var srcScale = srcTr.property('ADBE Scale').value;
        var sx = (srcScale && srcScale.length >= 1) ? srcScale[0] / 100 : 1;
        var sy = (srcScale && srcScale.length >= 2) ? srcScale[1] / 100 : 1;
        var rotDeg = 0;
        var rotProp = srcTr.property('ADBE Rotate Z') || srcTr.property('ADBE Rotation');
        if (rotProp) {
          try { rotDeg = rotProp.value; } catch (rErr) { rotDeg = 0; }
        }
        var rad = (rotDeg * Math.PI) / 180;
        var cosR = Math.cos(rad);
        var sinR = Math.sin(rad);

        var lineStep = 0;
        try {
          lineStep = srcDoc.autoLeading ? (Number(srcDoc.fontSize) || 60) * 1.2 : Number(srcDoc.leading) || (Number(srcDoc.fontSize) || 60) * 1.2;
        } catch (ldErr) {
          lineStep = (Number(srcDoc.fontSize) || 60) * 1.2;
        }

        var fullRect = src.sourceRectAtTime(timeNow, false);
        var origJust = srcDoc.justification;

        // Create a temporary LEFT-justified measurer so prefix widths always grow from x=0
        var measurer = src.duplicate();
        measurer.enabled = false;
        var mTxtProp = measurer.property('ADBE Text Properties').property('ADBE Text Document');
        var mInitDoc = mTxtProp.value;
        mInitDoc.justification = ParagraphJustification.LEFT_JUSTIFY;
        mTxtProp.setValue(mInitDoc);

        var specs = [];

        for (var lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
          var lineStr = rawLines[lineIdx];
          if (trimStr(lineStr).length === 0) continue;

          // Measure full line in LEFT-justified space
          var mDocLine = mTxtProp.value;
          mDocLine.justification = ParagraphJustification.LEFT_JUSTIFY;
          mDocLine.text = lineStr;
          mTxtProp.setValue(mDocLine);
          var lineRect = measurer.sourceRectAtTime(timeNow, false);

          // Exact X of this line's left edge in the SOURCE layer's local coordinate space
          var lineStartInSrc = fullRect.left;
          if (origJust === ParagraphJustification.CENTER_JUSTIFY) {
            lineStartInSrc = (fullRect.left + fullRect.width / 2) - (lineRect.width / 2);
          } else if (origJust === ParagraphJustification.RIGHT_JUSTIFY) {
            lineStartInSrc = (fullRect.left + fullRect.width) - lineRect.width;
          }

          // Exact Y of this line's top edge in the SOURCE layer's local coordinate space
          var lineTopInSrc = fullRect.top + lineIdx * lineStep;

          if (splitInto === 'lines') {
            specs.push({
              text: lineStr,
              targetCenterX: lineStartInSrc + lineRect.width / 2,
              targetCenterY: lineTopInSrc + lineRect.height / 2
            });
          } else {
            var tokens = getLineTokens(lineStr, splitInto);
            if (rtlText) {
              tokens.reverse();
            }

            for (var ti = 0; ti < tokens.length; ti++) {
              var tok = tokens[ti];
              var tokText = tok.value;

              // Measure substring from line start through end of token (preserves spaces & kerning!)
              var upToToken = lineStr.substring(0, tok.end);
              var mDocSub = mTxtProp.value;
              mDocSub.justification = ParagraphJustification.LEFT_JUSTIFY;
              mDocSub.text = upToToken;
              mTxtProp.setValue(mDocSub);
              var subRect = measurer.sourceRectAtTime(timeNow, false);

              // Measure token alone
              var mDocTok = mTxtProp.value;
              mDocTok.justification = ParagraphJustification.LEFT_JUSTIFY;
              mDocTok.text = tokText;
              mTxtProp.setValue(mDocTok);
              var tokRect = measurer.sourceRectAtTime(timeNow, false);

              // Token's exact left edge relative to line's left edge
              var tokOffsetFromLineLeft = (subRect.left + subRect.width - lineRect.left) - tokRect.width;
              var targetLeftInSrc = lineStartInSrc + tokOffsetFromLineLeft;
              var targetCenterX = targetLeftInSrc + tokRect.width / 2;
              var targetCenterY = lineTopInSrc + lineRect.height / 2;

              // Preserve vertical baseline offset for shorter characters/words (e.g. 'a' vs 'T')
              if (lineRect.height > 0 && tokRect.height > 0) {
                var tokTopDelta = tokRect.top - lineRect.top;
                targetCenterY = lineTopInSrc + tokTopDelta + tokRect.height / 2;
              }

              specs.push({
                text: tokText,
                targetCenterX: targetCenterX,
                targetCenterY: targetCenterY
              });
            }
          }
        }

        // Remove temp measurer
        measurer.remove();

        if (specs.length === 0) continue;

        // Create exploded layers with centered anchor placed EXACTLY at targetCenter in src local space
        var createdLayers = [];
        for (var k = 0; k < specs.length; k++) {
          var sp = specs[k];
          var dup = src.duplicate();
          dup.name = sp.text.length > 24 ? sp.text.substring(0, 24) : sp.text;
          var dTxtProp = dup.property('ADBE Text Properties').property('ADBE Text Document');
          var dDoc = dTxtProp.value;
          dDoc.justification = ParagraphJustification.LEFT_JUSTIFY;
          dDoc.text = sp.text;
          dTxtProp.setValue(dDoc);

          var dRect = dup.sourceRectAtTime(timeNow, false);
          var dTr = dup.property('ADBE Transform Group');
          var dAnc = dTr.property('ADBE Anchor Point');
          var dPos = dTr.property('ADBE Position');

          var newAncX = dRect.left + dRect.width / 2;
          var newAncY = dRect.top + dRect.height / 2;
          var oldAnc = dAnc.value;
          var newAnc = oldAnc.length >= 3 ? [newAncX, newAncY, oldAnc[2]] : [newAncX, newAncY];
          dAnc.setValue(newAnc);

          // Map targetCenter from source local space -> world/parent space
          var localDx = (sp.targetCenterX - srcAnchor[0]) * sx;
          var localDy = (sp.targetCenterY - srcAnchor[1]) * sy;
          var worldDx = localDx * cosR - localDy * sinR;
          var worldDy = localDx * sinR + localDy * cosR;

          var newPos = srcPos.length >= 3
            ? [srcPos[0] + worldDx, srcPos[1] + worldDy, srcPos[2]]
            : [srcPos[0] + worldDx, srcPos[1] + worldDy];
          if (dPos.numKeys === 0 && !dPos.dimensionsSeparated) {
            dPos.setValue(newPos);
          }
          createdLayers.push(dup);
          totalCreated++;
        }

        // Apply stacking order (Bottom to Top = first word at bottom, Top to Bottom = first word on top)
        if (layerOrder === 'bottom-to-top') {
          for (var bt = 0; bt < createdLayers.length; bt++) {
            createdLayers[bt].moveBefore(src);
          }
        } else {
          for (var tb = createdLayers.length - 1; tb >= 0; tb--) {
            createdLayers[tb].moveBefore(src);
          }
        }

        if (deleteOriginal) {
          src.remove();
        } else {
          src.enabled = false;
        }
      }

      if (totalCreated === 0) {
        return respond(false, 'explodeText', 'No text tokens found to split.');
      }

      return respond(true, 'explodeText', 'Split into ' + totalCreated + ' ' + splitInto + ' layer(s).', {
        created: totalCreated
      });
    } catch (e) {
      return respond(false, 'explodeText', 'Text Exploder error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 2: Text Preset Panel (Presetify-style 7 One-Click Text Presets)
   * Presets:
   *   - one-by-one      (1-1) : Crisp word-by-word reveal
   *   - bounce-vertical (▲▼)  : Vertical bounce + subtle scale pop
   *   - chars-up        (C↑)  : Characters slide up + fade
   *   - chars-left      (C←)  : Characters slide from right to left + fade
   *   - flash           (⚡)  : Energetic flicker / flash-in reveal
   *   - words-up        (W↑)  : Words slide up + fade
   *   - words-left      (W←)  : Words slide from right to left + fade
   * ─────────────────────────────────────────────────────────────────────────*/
  function addAnimatorBase(layer, name, basedOn, shapeType, easeHigh, easeLow) {
    var anims = layer.property('ADBE Text Properties').property('ADBE Text Animators');
    var anim = anims.addProperty('ADBE Text Animator');
    anim.name = name;
    var props = anim.property('ADBE Text Animator Properties');
    var sel = anim.property('ADBE Text Selectors').addProperty('ADBE Text Selector');
    try {
      var adv = sel.property('ADBE Text Range Advanced');
      // basedOn: 1 = Characters, 2 = Characters Excluding Spaces, 3 = Words, 4 = Lines
      adv.property('ADBE Text Range Type2').setValue(basedOn);
      // shapeType: 1 = Square, 2 = Ramp Up, 3 = Ramp Down, 4 = Triangle, 5 = Round, 6 = Smooth
      adv.property('ADBE Text Range Shape').setValue(shapeType);
      if (typeof easeHigh === 'number') adv.property('ADBE Text Levels Max Ease').setValue(easeHigh);
      if (typeof easeLow === 'number') adv.property('ADBE Text Levels Min Ease').setValue(easeLow);
    } catch (advErr) {}
    return { anim: anim, props: props, selector: sel };
  }

  function keyframeOffset(selector, t0, t1, startVal, endVal) {
    try {
      var off = selector.property('ADBE Text Percent Offset');
      off.setValueAtTime(t0, startVal);
      off.setValueAtTime(t1, endVal);
      setEase(off, off.nearestKeyIndex(t0), 65);
      setEase(off, off.nearestKeyIndex(t1), 85);
    } catch (e) {}
  }

  EF.applyTextPreset = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'applyTextPreset', 'Open a composition first.');
    }

    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      return respond(false, 'applyTextPreset', 'Select one or more Text layers first.');
    }

    var presetId = String(p.presetId || 'words-up');
    var dur = (typeof p.durationSec === 'number' && p.durationSec >= 0.15) ? p.durationSec : 0.65;

    app.beginUndoGroup('EditFlow: Text Preset (' + presetId + ')');
    try {
      var applied = 0;

      for (var i = 0; i < selected.length; i++) {
        var layer = selected[i];
        if (!(layer instanceof TextLayer) || layer.locked) continue;

        var t0 = (comp.time >= layer.inPoint && comp.time < layer.outPoint - 0.1) ? comp.time : layer.inPoint;
        var t1 = Math.min(layer.outPoint, t0 + dur);

        if (presetId === 'one-by-one') {
          var a1 = addAnimatorBase(layer, 'EF_OneByOne', 3, 1, 0, 0);
          var op1 = a1.props.addProperty('ADBE Text Opacity');
          op1.setValue(0);
          var st1 = a1.selector.property('ADBE Text Percent Start');
          st1.setValueAtTime(t0, 0);
          st1.setValueAtTime(t1, 100);
          applied++;
        } else if (presetId === 'bounce-vertical') {
          var a2 = addAnimatorBase(layer, 'EF_BounceV', 3, 2, 0, 100);
          var pos2 = a2.props.addProperty('ADBE Text Position 3D');
          pos2.setValue([0, 90, 0]);
          var sc2 = a2.props.addProperty('ADBE Text Scale 3D');
          sc2.setValue([80, 80, 100]);
          var op2 = a2.props.addProperty('ADBE Text Opacity');
          op2.setValue(0);
          keyframeOffset(a2.selector, t0, t1, -100, 100);
          // Also add a crisp elastic settle via slight bounce animator
          applied++;
        } else if (presetId === 'chars-up') {
          var a3 = addAnimatorBase(layer, 'EF_CharsUp', 1, 2, 20, 100);
          a3.props.addProperty('ADBE Text Position 3D').setValue([0, 80, 0]);
          a3.props.addProperty('ADBE Text Opacity').setValue(0);
          keyframeOffset(a3.selector, t0, t1, -100, 100);
          applied++;
        } else if (presetId === 'chars-left') {
          var a4 = addAnimatorBase(layer, 'EF_CharsLeft', 1, 2, 20, 100);
          a4.props.addProperty('ADBE Text Position 3D').setValue([95, 0, 0]);
          a4.props.addProperty('ADBE Text Opacity').setValue(0);
          keyframeOffset(a4.selector, t0, t1, -100, 100);
          applied++;
        } else if (presetId === 'flash') {
          var a5 = addAnimatorBase(layer, 'EF_Flash', 1, 1, 0, 0);
          a5.props.addProperty('ADBE Text Opacity').setValue(0);
          try {
            var adv5 = a5.selector.property('ADBE Text Range Advanced');
            adv5.property('ADBE Text Randomize Order').setValue(1);
          } catch (r5Err) {}
          var wig = a5.selector.property('ADBE Text Percent Start');
          wig.setValueAtTime(t0, 0);
          wig.setValueAtTime(t0 + (t1 - t0) * 0.25, 65);
          wig.setValueAtTime(t0 + (t1 - t0) * 0.45, 30);
          wig.setValueAtTime(t0 + (t1 - t0) * 0.70, 88);
          wig.setValueAtTime(t1, 100);
          applied++;
        } else if (presetId === 'words-up') {
          var a6 = addAnimatorBase(layer, 'EF_WordsUp', 3, 2, 20, 100);
          a6.props.addProperty('ADBE Text Position 3D').setValue([0, 90, 0]);
          a6.props.addProperty('ADBE Text Opacity').setValue(0);
          keyframeOffset(a6.selector, t0, t1, -100, 100);
          applied++;
        } else if (presetId === 'words-left') {
          var a7 = addAnimatorBase(layer, 'EF_WordsLeft', 3, 2, 20, 100);
          a7.props.addProperty('ADBE Text Position 3D').setValue([110, 0, 0]);
          a7.props.addProperty('ADBE Text Opacity').setValue(0);
          keyframeOffset(a7.selector, t0, t1, -100, 100);
          applied++;
        }
      }

      if (applied === 0) {
        return respond(false, 'applyTextPreset', 'Select at least one unlocked Text layer.');
      }
      return respond(true, 'applyTextPreset', 'Applied "' + presetId + '" to ' + applied + ' text layer(s).');
    } catch (e) {
      return respond(false, 'applyTextPreset', 'Preset error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 3: Anchor Point Tool (All Layer Types)
   * Supports 9-point grid, exact normalized X/Y, mask bounds, and Comp Center.
   * ─────────────────────────────────────────────────────────────────────────*/
  function anchorPresetToNorm(preset) {
    switch (preset) {
      case 'top-left': return [0, 0];
      case 'top-center': return [0.5, 0];
      case 'top-right': return [1, 0];
      case 'center-left': return [0, 0.5];
      case 'center': return [0.5, 0.5];
      case 'center-right': return [1, 0.5];
      case 'bottom-left': return [0, 1];
      case 'bottom-center': return [0.5, 1];
      case 'bottom-right': return [1, 1];
      default: return [0.5, 0.5];
    }
  }

  function shiftPosProp(prop, delta, isScalar) {
    if (!prop) return;
    if (prop.numKeys > 0) {
      for (var k = 1; k <= prop.numKeys; k++) {
        var kv = prop.keyValue(k);
        if (isScalar) {
          prop.setValueAtKey(k, kv + delta);
        } else if (kv instanceof Array) {
          var nv = [];
          for (var c = 0; c < kv.length; c++) {
            nv.push(c < 2 ? kv[c] + delta[c] : kv[c]);
          }
          prop.setValueAtKey(k, nv);
        }
      }
    } else {
      var v = prop.value;
      if (isScalar) {
        prop.setValue(v + delta);
      } else if (v instanceof Array) {
        var nv2 = [];
        for (var c2 = 0; c2 < v.length; c2++) {
          nv2.push(c2 < 2 ? v[c2] + delta[c2] : v[c2]);
        }
        prop.setValue(nv2);
      }
    }
  }

  EF.setAnchorPoint = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'setAnchorPoint', 'Open a composition first.');
    }
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      return respond(false, 'setAnchorPoint', 'Select one or more layers first.');
    }

    var norm = anchorPresetToNorm(p.preset || 'center');
    var nx = (typeof p.normX === 'number') ? Math.max(0, Math.min(1, p.normX)) : norm[0];
    var ny = (typeof p.normY === 'number') ? Math.max(0, Math.min(1, p.normY)) : norm[1];
    var includeMasks = Boolean(p.includeMasks);
    var centerInComp = Boolean(p.centerInComp);
    var t = comp.time;

    app.beginUndoGroup(centerInComp ? 'EditFlow: Center Anchor & Comp' : 'EditFlow: Move Anchor Point');
    try {
      var moved = 0;
      var skipped = 0;

      for (var i = 0; i < selected.length; i++) {
        var layer = selected[i];
        try {
          if (layer.locked) { skipped++; continue; }
          var tr = layer.property('ADBE Transform Group');
          if (!tr) { skipped++; continue; }
          var anchorProp = tr.property('ADBE Anchor Point');
          var posProp = tr.property('ADBE Position');
          var scaleProp = tr.property('ADBE Scale');
          if (!anchorProp || !posProp) { skipped++; continue; }

          var rect = null;
          if (typeof layer.sourceRectAtTime === 'function') {
            try { rect = layer.sourceRectAtTime(t, includeMasks); } catch (srErr) { rect = null; }
          }

          var left = 0;
          var top = 0;
          var width = 0;
          var height = 0;
          if (rect && (rect.width > 0 || rect.height > 0)) {
            left = rect.left;
            top = rect.top;
            width = rect.width;
            height = rect.height;
          } else if (typeof layer.width === 'number' && typeof layer.height === 'number') {
            width = layer.width;
            height = layer.height;
          } else {
            skipped++;
            continue;
          }

          var oldAnc = anchorProp.valueAtTime ? anchorProp.valueAtTime(t, false) : anchorProp.value;
          var newX = left + width * nx;
          var newY = top + height * ny;
          var newAnc = oldAnc.length >= 3 ? [newX, newY, oldAnc[2]] : [newX, newY];

          var dx = newX - oldAnc[0];
          var dy = newY - oldAnc[1];

          var sc = scaleProp ? (scaleProp.valueAtTime ? scaleProp.valueAtTime(t, false) : scaleProp.value) : [100, 100];
          var sx = sc[0] / 100;
          var sy = sc[1] / 100;
          var rotDeg = 0;
          var rotProp = tr.property('ADBE Rotate Z') || tr.property('ADBE Rotation');
          if (rotProp) {
            try { rotDeg = rotProp.valueAtTime ? rotProp.valueAtTime(t, false) : rotProp.value; } catch (rErr) { rotDeg = 0; }
          }
          var rad = (rotDeg * Math.PI) / 180;
          var cosR = Math.cos(rad);
          var sinR = Math.sin(rad);

          var scaledX = dx * sx;
          var scaledY = dy * sy;
          var worldDx = scaledX * cosR - scaledY * sinR;
          var worldDy = scaledX * sinR + scaledY * cosR;

          if (anchorProp.numKeys > 0) {
            anchorProp.setValueAtTime(t, newAnc);
          } else {
            anchorProp.setValue(newAnc);
          }

          if (centerInComp) {
            var cx = comp.width / 2;
            var cy = comp.height / 2;
            if (posProp.dimensionsSeparated) {
              var pxC = tr.property('ADBE Position_0');
              var pyC = tr.property('ADBE Position_1');
              if (pxC) { if (pxC.numKeys > 0) pxC.setValueAtTime(t, cx); else pxC.setValue(cx); }
              if (pyC) { if (pyC.numKeys > 0) pyC.setValueAtTime(t, cy); else pyC.setValue(cy); }
            } else {
              var curP = posProp.valueAtTime ? posProp.valueAtTime(t, false) : posProp.value;
              var centerP = curP.length >= 3 ? [cx, cy, curP[2]] : [cx, cy];
              if (posProp.numKeys > 0) posProp.setValueAtTime(t, centerP); else posProp.setValue(centerP);
            }
          } else if (posProp.dimensionsSeparated) {
            shiftPosProp(tr.property('ADBE Position_0'), worldDx, true);
            shiftPosProp(tr.property('ADBE Position_1'), worldDy, true);
          } else {
            shiftPosProp(posProp, [worldDx, worldDy], false);
          }

          moved++;
        } catch (lyrErr) {
          skipped++;
        }
      }

      if (moved === 0) {
        return respond(false, 'setAnchorPoint', 'Could not update anchor point (layer locked or unsupported).');
      }

      var label = centerInComp
        ? 'COMP CENTER'
        : (p.preset ? String(p.preset).replace('-', ' ').toUpperCase() : (Math.round(nx * 100) + '%, ' + Math.round(ny * 100) + '%'));
      return respond(true, 'setAnchorPoint', 'Anchor set to ' + label + ' on ' + moved + ' layer(s)' + (skipped > 0 ? ' (' + skipped + ' skipped)' : '') + '.', {
        moved: moved,
        skipped: skipped
      });
    } catch (e) {
      return respond(false, 'setAnchorPoint', 'Anchor error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 4: Layer Tools (Create Null / Create Adjustment Layer)
   * ─────────────────────────────────────────────────────────────────────────*/
  function getSelectedSpan(comp, selected) {
    if (!selected || selected.length === 0) {
      return { inPt: 0, outPt: comp.duration, topLayer: null };
    }
    var minIn = selected[0].inPoint;
    var maxOut = selected[0].outPoint;
    var topLayer = selected[0];
    for (var i = 1; i < selected.length; i++) {
      if (selected[i].inPoint < minIn) minIn = selected[i].inPoint;
      if (selected[i].outPoint > maxOut) maxOut = selected[i].outPoint;
      if (selected[i].index < topLayer.index) topLayer = selected[i];
    }
    return { inPt: minIn, outPt: maxOut, topLayer: topLayer };
  }

  EF.createNull = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'createNull', 'Open a composition first.');
    }

    var parentSelected = (typeof p.parentSelected === 'boolean') ? p.parentSelected : true;
    var selected = [];
    if (comp.selectedLayers) {
      for (var s = 0; s < comp.selectedLayers.length; s++) {
        selected.push(comp.selectedLayers[s]);
      }
    }

    app.beginUndoGroup('EditFlow: Create Null');
    try {
      var span = getSelectedSpan(comp, selected);
      var nullLayer = comp.layers.addNull(comp.duration);
      nullLayer.name = 'Null Ctrl';

      // Center anchor point & place in middle of comp
      var tr = nullLayer.property('ADBE Transform Group');
      tr.property('ADBE Anchor Point').setValue([50, 50]);
      tr.property('ADBE Position').setValue([comp.width / 2, comp.height / 2]);

      if (span.topLayer) {
        nullLayer.moveBefore(span.topLayer);
        nullLayer.inPoint = span.inPt;
        nullLayer.outPoint = span.outPt;
      }

      var parentedCount = 0;
      if (parentSelected && selected.length > 0) {
        for (var i = 0; i < selected.length; i++) {
          var lyr = selected[i];
          if (lyr.locked || lyr === nullLayer) continue;
          try {
            if (!lyr.parent) {
              lyr.parent = nullLayer;
              parentedCount++;
            }
          } catch (parErr) {}
        }
      }

      var msg = parentedCount > 0
        ? 'Created Null & parented ' + parentedCount + ' layer(s).'
        : 'Created Null layer.';
      return respond(true, 'createNull', msg, { name: nullLayer.name, parented: parentedCount });
    } catch (e) {
      return respond(false, 'createNull', 'Create Null error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  EF.createAdjustmentLayer = function () {
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'createAdjustmentLayer', 'Open a composition first.');
    }

    var selected = [];
    if (comp.selectedLayers) {
      for (var s = 0; s < comp.selectedLayers.length; s++) {
        selected.push(comp.selectedLayers[s]);
      }
    }

    app.beginUndoGroup('EditFlow: Create Adjustment Layer');
    try {
      var span = getSelectedSpan(comp, selected);
      var adj = comp.layers.addSolid([1, 1, 1], 'Adjustment Layer', comp.width, comp.height, comp.pixelAspect, comp.duration);
      adj.adjustmentLayer = true;

      if (span.topLayer) {
        adj.moveBefore(span.topLayer);
        adj.inPoint = span.inPt;
        adj.outPoint = span.outPt;
      }

      return respond(true, 'createAdjustmentLayer', 'Created Adjustment Layer.', { name: adj.name });
    } catch (e) {
      return respond(false, 'createAdjustmentLayer', 'Adjustment Layer error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  EF.createCamera = function () {
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'createCamera', 'Open a composition first.');
    }

    var selected = [];
    if (comp.selectedLayers) {
      for (var s = 0; s < comp.selectedLayers.length; s++) {
        selected.push(comp.selectedLayers[s]);
      }
    }

    app.beginUndoGroup('EditFlow: Create Camera');
    try {
      var span = getSelectedSpan(comp, selected);
      var cam = comp.layers.addCamera('Camera 1', [comp.width / 2, comp.height / 2]);
      if (span.topLayer) {
        cam.moveBefore(span.topLayer);
        cam.inPoint = span.inPt;
        cam.outPoint = span.outPt;
      }
      return respond(true, 'createCamera', 'Created Camera 1.', { name: cam.name });
    } catch (e) {
      return respond(false, 'createCamera', 'Create Camera error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  function hexToRgb01(hex) {
    var clean = String(hex || '#000000').replace('#', '');
    if (clean.length === 3) {
      clean = clean.charAt(0) + clean.charAt(0) + clean.charAt(1) + clean.charAt(1) + clean.charAt(2) + clean.charAt(2);
    }
    var n = parseInt(clean, 16);
    if (isNaN(n)) return [0, 0, 0];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  EF.createSolid = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'createSolid', 'Open a composition first.');
    }

    var colorHex = p.color || '#000000';
    var rgb = hexToRgb01(colorHex);
    var selected = [];
    if (comp.selectedLayers) {
      for (var s = 0; s < comp.selectedLayers.length; s++) {
        selected.push(comp.selectedLayers[s]);
      }
    }

    app.beginUndoGroup('EditFlow: Create Solid');
    try {
      var span = getSelectedSpan(comp, selected);
      var solid = comp.layers.addSolid(rgb, 'Solid', comp.width, comp.height, comp.pixelAspect, comp.duration);
      if (span.topLayer) {
        solid.moveBefore(span.topLayer);
        solid.inPoint = span.inPt;
        solid.outPoint = span.outPt;
      }
      return respond(true, 'createSolid', 'Created Solid (' + colorHex.toUpperCase() + ').', { name: solid.name });
    } catch (e) {
      return respond(false, 'createSolid', 'Create Solid error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  function getOrCreateFolder(name) {
    for (var i = 1; i <= app.project.numItems; i++) {
      var it = app.project.item(i);
      if (it instanceof FolderItem && it.name === name && it.parentFolder === app.project.rootFolder) {
        return it;
      }
    }
    return app.project.items.addFolder(name);
  }

  function fileExt(name) {
    var s = String(name || '');
    var dot = s.lastIndexOf('.');
    return dot !== -1 ? s.substring(dot + 1).toLowerCase() : '';
  }

  EF.organizeFiles = function () {
    if (!app.project || app.project.numItems === 0) {
      return respond(false, 'organizeFiles', 'No items in the Project panel.');
    }

    app.beginUndoGroup('EditFlow: Organize Files');
    try {
      var fComps = getOrCreateFolder('01_Comps');
      var fVideo = getOrCreateFolder('02_Footage');
      var fImages = getOrCreateFolder('03_Images');
      var fAudio = getOrCreateFolder('04_Audio');
      var fSolids = getOrCreateFolder('05_Solids');

      var videoExts = '|mp4|mov|mkv|avi|webm|mxf|wmv|flv|';
      var imageExts = '|png|jpg|jpeg|jfif|webp|psd|ai|eps|svg|tif|tiff|gif|bmp|';
      var audioExts = '|mp3|wav|m4a|aac|ogg|flac|wma|';

      var toMove = [];
      for (var i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (it instanceof FolderItem) continue;
        if (it.parentFolder !== app.project.rootFolder) continue;
        toMove.push(it);
      }

      var moved = 0;
      for (var m = 0; m < toMove.length; m++) {
        var item = toMove[m];
        var target = null;

        if (item instanceof CompItem) {
          target = fComps;
        } else if (item instanceof FootageItem) {
          if (item.mainSource instanceof SolidSource) {
            target = fSolids;
          } else {
            var ext = fileExt(item.name);
            var extTok = '|' + ext + '|';
            if (videoExts.indexOf(extTok) !== -1) {
              target = fVideo;
            } else if (imageExts.indexOf(extTok) !== -1) {
              target = fImages;
            } else if (audioExts.indexOf(extTok) !== -1) {
              target = fAudio;
            } else if (item.hasAudio && !item.hasVideo) {
              target = fAudio;
            } else if (item.hasVideo) {
              target = fVideo;
            }
          }
        }

        if (target && item.parentFolder !== target) {
          item.parentFolder = target;
          moved++;
        }
      }

      // Clean up any empty folders we just created
      var folders = [fComps, fVideo, fImages, fAudio, fSolids];
      for (var fi = 0; fi < folders.length; fi++) {
        if (folders[fi].numItems === 0) {
          try { folders[fi].remove(); } catch (remErr) {}
        }
      }

      return respond(true, 'organizeFiles', moved > 0 ? 'Organized ' + moved + ' item(s) into folders.' : 'Project panel is already organized.', { moved: moved });
    } catch (e) {
      return respond(false, 'organizeFiles', 'Organize error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  EF.trimToLayerBelow = function () {
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'trimToLayerBelow', 'Open a composition first.');
    }
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      return respond(false, 'trimToLayerBelow', 'Select a layer first.');
    }

    app.beginUndoGroup('EditFlow: Trim to Layer Below');
    try {
      var trimmed = 0;
      for (var i = 0; i < selected.length; i++) {
        var lyr = selected[i];
        if (lyr.locked) continue;
        if (lyr.index >= comp.numLayers) continue;
        var below = comp.layer(lyr.index + 1);
        if (!below) continue;
        lyr.inPoint = below.inPoint;
        lyr.outPoint = below.outPoint;
        trimmed++;
      }

      if (trimmed === 0) {
        return respond(false, 'trimToLayerBelow', 'No unlocked layer below the selected layer.');
      }
      return respond(true, 'trimToLayerBelow', 'Trimmed ' + trimmed + ' layer(s) to match layer below.', { trimmed: trimmed });
    } catch (e) {
      return respond(false, 'trimToLayerBelow', 'Trim error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 5: BOUNCr (Inertial Bounce / Overshoot Expression Applier)
   * ─────────────────────────────────────────────────────────────────────────*/
  function getBounceExpression(mode) {
    if (mode === 'bounce-back') {
      return [
        'e = 0.65; g = 4500; nMax = 5;',
        'n = 0; if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }',
        'if (n > 1) {',
        '  t = time - key(n).time;',
        '  dt = thisComp.frameDuration;',
        '  vEnd = velocityAtTime(key(n).time - dt / 4);',
        '  vMid = velocityAtTime((key(n - 1).time + key(n).time) / 2) * 0.7;',
        '  v = -(length(vEnd) > length(vMid) * 0.4 ? vEnd : vMid) * e;',
        '  vl = length(v);',
        '  if (typeof value === "number") { vu = (v < 0) ? -1 : 1; } else { vu = (vl > 0) ? normalize(v) : [0, 0]; }',
        '  tCur = 0; segDur = 2 * vl / g; tNext = segDur; nb = 1;',
        '  while (tNext < t && nb <= nMax && segDur > 0.001) { vl *= e; segDur *= e; tCur = tNext; tNext += segDur; nb++; }',
        '  if (nb <= nMax && vl > 0) { delta = t - tCur; value + vu * delta * (vl - g * delta / 2); } else { value; }',
        '} else { value; }'
      ].join('\n');
    }
    var amp = 0.05;
    var freq = 2.0;
    var decay = 5.0;
    var maxT = 1.2;
    if (mode === 'overshoot-plus') {
      amp = 0.08; freq = 2.6; decay = 4.2; maxT = 1.6;
    } else if (mode === 'springy') {
      amp = 0.11; freq = 3.5; decay = 3.0; maxT = 2.0;
    }
    // Works on BOTH linear AND Easy Ease (F9) keyframes by checking midpoint velocity fallback!
    return [
      'amp = ' + amp + '; freq = ' + freq + '; decay = ' + decay + ';',
      'n = 0; if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }',
      'if (n > 1) {',
      '  t = time - key(n).time;',
      '  if (t > 0 && t < ' + maxT + ') {',
      '    dt = thisComp.frameDuration;',
      '    vEnd = velocityAtTime(key(n).time - dt / 4);',
      '    vMid = velocityAtTime((key(n - 1).time + key(n).time) / 2) * 0.65;',
      '    v = (length(vEnd) > length(vMid) * 0.4) ? vEnd : vMid;',
      '    value + v * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t);',
      '  } else { value; }',
      '} else { value; }'
    ].join('\n');
  }

  EF.applyBouncr = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'applyBouncr', 'Open a composition first.');
    }
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      return respond(false, 'applyBouncr', 'Select one or more layers first.');
    }

    var targetProp = String(p.property || 'scale');
    var exprMode = String(p.expression || 'overshoot-plus');
    var expr = getBounceExpression(exprMode);

    app.beginUndoGroup('EditFlow: BOUNCr (' + exprMode + ')');
    try {
      var applied = 0;
      var missingKeys = 0;

      for (var i = 0; i < selected.length; i++) {
        var lyr = selected[i];
        if (lyr.locked) continue;
        var tr = lyr.property('ADBE Transform Group');
        if (!tr) continue;

        if (targetProp === 'selected') {
          var props = lyr.selectedProperties;
          for (var sp = 0; sp < props.length; sp++) {
            if (props[sp].canSetExpression) {
              props[sp].expression = expr;
              if (props[sp].numKeys < 2) missingKeys++;
              applied++;
            }
          }
        } else if (targetProp === 'position') {
          var pos = tr.property('ADBE Position');
          if (pos && pos.dimensionsSeparated) {
            var px = tr.property('ADBE Position_0');
            var py = tr.property('ADBE Position_1');
            if (px && px.canSetExpression) { px.expression = expr; if (px.numKeys < 2) missingKeys++; applied++; }
            if (py && py.canSetExpression) { py.expression = expr; if (py.numKeys < 2) missingKeys++; applied++; }
          } else if (pos && pos.canSetExpression) {
            pos.expression = expr;
            if (pos.numKeys < 2) missingKeys++;
            applied++;
          }
        } else if (targetProp === 'rotation') {
          var rot = tr.property('ADBE Rotate Z') || tr.property('ADBE Rotation');
          if (rot && rot.canSetExpression) { rot.expression = expr; if (rot.numKeys < 2) missingKeys++; applied++; }
        } else if (targetProp === 'opacity') {
          var op = tr.property('ADBE Opacity');
          if (op && op.canSetExpression) { op.expression = expr; if (op.numKeys < 2) missingKeys++; applied++; }
        } else {
          // scale
          var sc = tr.property('ADBE Scale');
          if (sc && sc.canSetExpression) { sc.expression = expr; if (sc.numKeys < 2) missingKeys++; applied++; }
        }
      }

      if (applied === 0) {
        return respond(false, 'applyBouncr', 'No animatable property found on selected layer(s).');
      }
      var msg = missingKeys > 0
        ? 'Applied ' + exprMode + ' — add 2+ keyframes on ' + targetProp + ' to see bounce!'
        : 'Applied ' + exprMode + ' to ' + applied + ' property(s).';
      return respond(true, 'applyBouncr', msg);
    } catch (e) {
      return respond(false, 'applyBouncr', 'BOUNCr error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 6: Taper Control (Shape Layer Stroke Taper Start/End Length)
   * ─────────────────────────────────────────────────────────────────────────*/
  function applyTaperRecursive(group, startLen, endLen) {
    var count = 0;
    if (!group || typeof group.numProperties !== 'number') return 0;
    for (var i = 1; i <= group.numProperties; i++) {
      var prop = group.property(i);
      if (!prop) continue;
      if (prop.matchName === 'ADBE Vector Graphic - Stroke') {
        try {
          var taper = prop.property('ADBE Vector Stroke Taper');
          if (taper) {
            var sl = taper.property('ADBE Vector Taper Start Length');
            var el = taper.property('ADBE Vector Taper End Length');
            if (sl) sl.setValue(startLen);
            if (el) el.setValue(endLen);
            count++;
          }
        } catch (tErr) {}
      } else if (prop.propertyType === PropertyType.INDEXED_GROUP || prop.propertyType === PropertyType.NAMED_GROUP) {
        count += applyTaperRecursive(prop, startLen, endLen);
      }
    }
    return count;
  }

  EF.applyTaper = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'applyTaper', 'Open a composition first.');
    }
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      return respond(false, 'applyTaper', 'Select a Shape layer first.');
    }

    var startLen = (typeof p.startLength === 'number') ? Math.max(0, Math.min(100, p.startLength)) : 0;
    var endLen = (typeof p.endLength === 'number') ? Math.max(0, Math.min(100, p.endLength)) : 0;

    app.beginUndoGroup('EditFlow: Taper Control');
    try {
      var updated = 0;
      for (var i = 0; i < selected.length; i++) {
        var lyr = selected[i];
        if (!(lyr instanceof ShapeLayer) || lyr.locked) continue;
        var contents = lyr.property('ADBE Root Vectors Group');
        updated += applyTaperRecursive(contents, startLen, endLen);
      }

      if (updated === 0) {
        return respond(false, 'applyTaper', 'No Stroke found on selected Shape layer(s).');
      }
      return respond(true, 'applyTaper', 'Taper set (' + startLen + ' / ' + endLen + ') on ' + updated + ' stroke(s).');
    } catch (e) {
      return respond(false, 'applyTaper', 'Taper error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 7: SRT Captions Importer
   * ─────────────────────────────────────────────────────────────────────────*/
  function parseSrtTime(ts) {
    var m = String(ts || '').match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) return 0;
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
  }

  function parseSrtText(raw) {
    var normalized = String(raw || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    var blocks = normalized.split(/\n{2,}/);
    var cues = [];
    for (var i = 0; i < blocks.length; i++) {
      var lines = blocks[i].split('\n');
      if (lines.length < 2) continue;
      var timeIdx = -1;
      for (var l = 0; l < Math.min(2, lines.length); l++) {
        if (lines[l].indexOf('-->') !== -1) {
          timeIdx = l;
          break;
        }
      }
      if (timeIdx === -1) continue;
      var parts = lines[timeIdx].split('-->');
      var tIn = parseSrtTime(parts[0]);
      var tOut = parseSrtTime(parts[1]);
      var textLines = [];
      for (var tl = timeIdx + 1; tl < lines.length; tl++) {
        var cleaned = trimStr(lines[tl].replace(/<[^>]+>/g, ''));
        if (cleaned.length > 0) textLines.push(cleaned);
      }
      if (textLines.length > 0 && tOut > tIn) {
        cues.push({ start: tIn, end: tOut, text: textLines.join('\r') });
      }
    }
    return cues;
  }

  EF.importSrt = function () {
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'importSrt', 'Open a composition first.');
    }

    var srtFile = File.openDialog('Select an SRT subtitle file', '*.srt');
    if (!srtFile) {
      return respond(false, 'importSrt', 'Cancelled.');
    }

    srtFile.encoding = 'UTF-8';
    if (!srtFile.open('r')) {
      return respond(false, 'importSrt', 'Could not open SRT file.');
    }
    var content = srtFile.read();
    srtFile.close();

    var cues = parseSrtText(content);
    if (cues.length === 0) {
      return respond(false, 'importSrt', 'No valid captions found in SRT file.');
    }

    app.beginUndoGroup('EditFlow: Import SRT Captions');
    try {
      var posX = comp.width / 2;
      var posY = Math.round(comp.height * 0.78);
      var fontSize = Math.round(comp.width * 0.055);

      for (var i = 0; i < cues.length; i++) {
        var cue = cues[i];
        var tLayer = comp.layers.addText(cue.text);
        tLayer.name = 'SRT ' + (i + 1) + ': ' + cue.text.replace(/\r/g, ' ').substring(0, 18);
        var docProp = tLayer.property('ADBE Text Properties').property('ADBE Text Document');
        var doc = docProp.value;
        doc.fontSize = fontSize;
        doc.fillColor = [1, 1, 1];
        doc.justification = ParagraphJustification.CENTER_JUSTIFY;
        docProp.setValue(doc);

        var tr = tLayer.property('ADBE Transform Group');
        tr.property('ADBE Position').setValue([posX, posY]);
        tLayer.inPoint = cue.start;
        tLayer.outPoint = cue.end;
      }

      return respond(true, 'importSrt', 'Imported ' + cues.length + ' caption(s) onto timeline.', { count: cues.length });
    } catch (e) {
      return respond(false, 'importSrt', 'SRT import error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 8: Quick Shape Layers (Most-Used Preset Objects)
   * ─────────────────────────────────────────────────────────────────────────*/
  EF.createShape = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'createShape', 'Open a composition first.');
    }

    var shapeType = String(p.shapeType || 'rect');
    var colorHex = String(p.color || '#22C55E');
    var rgb = hexToRgb01(colorHex);

    var selected = [];
    if (comp.selectedLayers) {
      for (var s = 0; s < comp.selectedLayers.length; s++) {
        selected.push(comp.selectedLayers[s]);
      }
    }

    app.beginUndoGroup('EditFlow: Create Shape (' + shapeType + ')');
    try {
      var span = getSelectedSpan(comp, selected);
      var layer = comp.layers.addShape();
      var contents = layer.property('ADBE Root Vectors Group');
      var grp = contents.addProperty('ADBE Vector Group');
      var grpContents = grp.property('ADBE Vectors Group');
      var cx = comp.width / 2;
      var cy = comp.height / 2;

      if (shapeType === 'pill') {
        layer.name = 'Pill Box';
        var pillRect = grpContents.addProperty('ADBE Vector Shape - Rect');
        pillRect.property('ADBE Vector Rect Size').setValue([Math.round(comp.width * 0.65), 110]);
        pillRect.property('ADBE Vector Rect Roundness').setValue(55);
        var pillFill = grpContents.addProperty('ADBE Vector Graphic - Fill');
        pillFill.property('ADBE Vector Fill Color').setValue(rgb);
        var pillStroke = grpContents.addProperty('ADBE Vector Graphic - Stroke');
        pillStroke.property('ADBE Vector Stroke Color').setValue([1, 1, 1]);
        pillStroke.property('ADBE Vector Stroke Width').setValue(2);
        pillStroke.property('ADBE Vector Stroke Opacity').setValue(18);
      } else if (shapeType === 'glow-circle') {
        layer.name = 'Glow Circle';
        var gEll = grpContents.addProperty('ADBE Vector Shape - Ellipse');
        gEll.property('ADBE Vector Ellipse Size').setValue([240, 240]);
        var gFill = grpContents.addProperty('ADBE Vector Graphic - Fill');
        gFill.property('ADBE Vector Fill Color').setValue(rgb);
        var fx = layer.property('ADBE Effect Parade');
        if (fx && fx.canAddProperty('ADBE Fast Box Blur')) {
          var blur = fx.addProperty('ADBE Fast Box Blur');
          blur.property('ADBE Fast Box Blur-0001').setValue(65);
        } else if (fx && fx.canAddProperty('ADBE Gaussian Blur 2')) {
          var gb = fx.addProperty('ADBE Gaussian Blur 2');
          gb.property('ADBE Gaussian Blur 2-0001').setValue(120);
        }
      } else if (shapeType === 'circle') {
        layer.name = 'Circle';
        var ell = grpContents.addProperty('ADBE Vector Shape - Ellipse');
        ell.property('ADBE Vector Ellipse Size').setValue([280, 280]);
        var cFill = grpContents.addProperty('ADBE Vector Graphic - Fill');
        cFill.property('ADBE Vector Fill Color').setValue(rgb);
      } else if (shapeType === 'ring') {
        layer.name = 'Ring';
        var rEll = grpContents.addProperty('ADBE Vector Shape - Ellipse');
        rEll.property('ADBE Vector Ellipse Size').setValue([280, 280]);
        var rStroke = grpContents.addProperty('ADBE Vector Graphic - Stroke');
        rStroke.property('ADBE Vector Stroke Color').setValue(rgb);
        rStroke.property('ADBE Vector Stroke Width').setValue(10);
      } else if (shapeType === 'line') {
        layer.name = 'Line';
        var pathProp = grpContents.addProperty('ADBE Vector Shape - Group').property('ADBE Vector Shape');
        var lineShape = new Shape();
        var halfW = Math.round(comp.width * 0.30);
        lineShape.vertices = [[-halfW, 0], [halfW, 0]];
        lineShape.closed = false;
        pathProp.setValue(lineShape);
        var lStroke = grpContents.addProperty('ADBE Vector Graphic - Stroke');
        lStroke.property('ADBE Vector Stroke Color').setValue(rgb);
        lStroke.property('ADBE Vector Stroke Width').setValue(8);
        lStroke.property('ADBE Vector Stroke Line Cap').setValue(2); // Round Cap
      } else if (shapeType === 'triangle') {
        layer.name = 'Triangle';
        var star = grpContents.addProperty('ADBE Vector Shape - Star');
        star.property('ADBE Vector Star Type').setValue(2); // Polygon
        star.property('ADBE Vector Star Points').setValue(3);
        star.property('ADBE Vector Star Outer Radius').setValue(140);
        var tFill = grpContents.addProperty('ADBE Vector Graphic - Fill');
        tFill.property('ADBE Vector Fill Color').setValue(rgb);
      } else {
        // rect
        layer.name = 'Rectangle';
        var rect = grpContents.addProperty('ADBE Vector Shape - Rect');
        rect.property('ADBE Vector Rect Size').setValue([420, 180]);
        rect.property('ADBE Vector Rect Roundness').setValue(20);
        var fill = grpContents.addProperty('ADBE Vector Graphic - Fill');
        fill.property('ADBE Vector Fill Color').setValue(rgb);
      }

      // Position cleanly in center of comp
      var tr = layer.property('ADBE Transform Group');
      tr.property('ADBE Anchor Point').setValue([0, 0]);
      tr.property('ADBE Position').setValue([cx, cy]);

      if (span.topLayer) {
        layer.moveBefore(span.topLayer);
        layer.inPoint = span.inPt;
        layer.outPoint = span.outPt;
      }

      return respond(true, 'createShape', 'Created "' + layer.name + '" shape layer.', { name: layer.name });
    } catch (e) {
      return respond(false, 'createShape', 'Create Shape error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 9: Quick Effects (Scalable 1-click effect applier)
   * Currently: deep-glow, cc-vignette, black-and-white
   * ─────────────────────────────────────────────────────────────────────────*/
  EF.applyQuickEffect = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'applyQuickEffect', 'Open a composition first.');
    }
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      return respond(false, 'applyQuickEffect', 'Select one or more layers first.');
    }

    var effectId = String(p.effectId || 'deep-glow');
    app.beginUndoGroup('EditFlow: Effect (' + effectId + ')');
    try {
      var applied = 0;
      var usedFallback = false;

      for (var i = 0; i < selected.length; i++) {
        var lyr = selected[i];
        if (lyr.locked) continue;
        var fx = lyr.property('ADBE Effect Parade');
        if (!fx) continue;

        if (effectId === 'deep-glow') {
          // Use real Deep Glow if installed; otherwise stack 2 native Glows for smooth falloff
          var dg = null;
          if (fx.canAddProperty('PEDG')) {
            try { dg = fx.addProperty('PEDG'); } catch (dg1) {}
          }
          if (!dg && fx.canAddProperty('Deep Glow')) {
            try { dg = fx.addProperty('Deep Glow'); } catch (dg2) {}
          }
          if (dg) {
            applied++;
          } else if (fx.canAddProperty('ADBE Glo2')) {
            usedFallback = true;
            var g1 = fx.addProperty('ADBE Glo2');
            g1.name = 'Deep Glow (Core)';
            try {
              g1.property('ADBE Glo2-0002').setValue(55); // Threshold
              g1.property('ADBE Glo2-0003').setValue(25); // Radius
              g1.property('ADBE Glo2-0004').setValue(0.6); // Intensity
            } catch (ge1) {}
            var g2 = fx.addProperty('ADBE Glo2');
            g2.name = 'Deep Glow (Soft)';
            try {
              g2.property('ADBE Glo2-0002').setValue(45);
              g2.property('ADBE Glo2-0003').setValue(180);
              g2.property('ADBE Glo2-0004').setValue(0.4);
            } catch (ge2) {}
            applied++;
          }
        } else if (effectId === 'cc-vignette') {
          var vig = null;
          if (fx.canAddProperty('CS Vignette')) {
            try { vig = fx.addProperty('CS Vignette'); } catch (v1) {}
          }
          if (!vig && fx.canAddProperty('CC Vignette')) {
            try { vig = fx.addProperty('CC Vignette'); } catch (v2) {}
          }
          if (vig) {
            try {
              vig.property('CS Vignette-0001').setValue(65); // Amount
              vig.property('CS Vignette-0002').setValue(55); // Angle of View
            } catch (ve) {}
            applied++;
          }
        } else if (effectId === 'black-and-white') {
          var bw = null;
          if (fx.canAddProperty('ADBE Black&White')) {
            try { bw = fx.addProperty('ADBE Black&White'); } catch (b1) {}
          }
          if (bw) {
            applied++;
          } else if (fx.canAddProperty('ADBE HUE SATURATION')) {
            var hs = fx.addProperty('ADBE HUE SATURATION');
            hs.name = 'Black & White';
            try { hs.property('ADBE HUE SATURATION-0005').setValue(-100); } catch (he) {}
            applied++;
          }
        }
      }

      if (applied === 0) {
        return respond(false, 'applyQuickEffect', 'Could not apply effect to selected layer(s).');
      }

      var note = usedFallback ? ' (stacked 2x native Glow)' : '';
      return respond(true, 'applyQuickEffect', 'Applied ' + effectId + note + ' to ' + applied + ' layer(s).');
    } catch (e) {
      return respond(false, 'applyQuickEffect', 'Effect error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 10: Text Gradient Studio (2/3-Color Shaded Text + Edge + Glow)
   * Auto-fits gradient points directly to each text layer's real bounds!
   * ─────────────────────────────────────────────────────────────────────────*/
  function removeEffectsByNames(fx, names) {
    for (var i = fx.numProperties; i >= 1; i--) {
      var prop = fx.property(i);
      if (!prop) continue;
      for (var n = 0; n < names.length; n++) {
        if (prop.name === names[n] || prop.matchName === names[n]) {
          try { prop.remove(); } catch (rErr) {}
          break;
        }
      }
    }
  }

  function getLayerCompBounds(layer, t) {
    var rect = null;
    try { rect = layer.sourceRectAtTime(t, false); } catch (srErr) { rect = null; }
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      return { left: 0, right: layer.width || 400, top: 0, bottom: layer.height || 120, cx: (layer.width || 400) / 2, cy: (layer.height || 120) / 2 };
    }
    var tr = layer.property('ADBE Transform Group');
    var anc = tr.property('ADBE Anchor Point').valueAtTime(t, false);
    var pos = tr.property('ADBE Position').valueAtTime(t, false);
    var sc = tr.property('ADBE Scale').valueAtTime(t, false);
    var sx = sc[0] / 100;
    var sy = sc[1] / 100;

    var lx0 = rect.left;
    var lx1 = rect.left + rect.width;
    var ly0 = rect.top;
    var ly1 = rect.top + rect.height;

    // Map corners to layer-parent (or comp) space if no parent
    var wx0 = pos[0] + (lx0 - anc[0]) * sx;
    var wx1 = pos[0] + (lx1 - anc[0]) * sx;
    var wy0 = pos[1] + (ly0 - anc[1]) * sy;
    var wy1 = pos[1] + (ly1 - anc[1]) * sy;

    return {
      left: Math.min(wx0, wx1),
      right: Math.max(wx0, wx1),
      top: Math.min(wy0, wy1),
      bottom: Math.max(wy0, wy1),
      cx: (wx0 + wx1) / 2,
      cy: (wy0 + wy1) / 2
    };
  }

  EF.applyTextGradient = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'applyTextGradient', 'Open a composition first.');
    }
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      return respond(false, 'applyTextGradient', 'Select one or more Text layers first.');
    }

    var c1 = hexToRgb01(p.color1 || '#6EE7B7');
    var c2 = hexToRgb01(p.color2 || '#22C55E');
    var c3 = p.useThreeColors ? hexToRgb01(p.color3 || '#15803D') : c2;
    var useThree = Boolean(p.useThreeColors);
    var dir = String(p.direction || 'top-bottom');
    var addEdge = (typeof p.crispEdge === 'boolean') ? p.crispEdge : true;
    var addGlow = (typeof p.softGlow === 'boolean') ? p.softGlow : true;
    var glowPct = (typeof p.glowPercent === 'number' && !isNaN(p.glowPercent)) ? Math.max(0, Math.min(300, p.glowPercent)) : 100;
    var glowFactor = glowPct / 100;
    var addShadow = (typeof p.dropShadow === 'boolean') ? p.dropShadow : true;
    var t = comp.time;

    app.beginUndoGroup('EditFlow: Text Gradient');
    try {
      var applied = 0;

      for (var i = 0; i < selected.length; i++) {
        var lyr = selected[i];
        if (lyr.locked) continue;
        var fx = lyr.property('ADBE Effect Parade');
        if (!fx) continue;

        // Cleanly replace previous EditFlow gradient/glow/shadow effects
        removeEffectsByNames(fx, [
          'ADBE Ramp',
          'ADBE 4ColorGradient',
          'EF_Grad_Ramp',
          'EF_Grad_3Color',
          'EF_Grad_Glow_Core',
          'EF_Grad_Glow_Soft',
          'EF_Grad_Shadow',
          'EF_Grad_Bevel'
        ]);

        // IMPORTANT: In After Effects, Ramp / 4-Color Gradient on a TextLayer
        // use LAYER-LOCAL coordinates (sourceRectAtTime), NOT comp coordinates!
        var rect = null;
        try { rect = lyr.sourceRectAtTime(t, false); } catch (srE) { rect = null; }
        var x0 = rect ? rect.left : 0;
        var x1 = rect ? (rect.left + rect.width) : (lyr.width || 400);
        var y0 = rect ? rect.top : 0;
        var y1 = rect ? (rect.top + rect.height) : (lyr.height || 120);
        var cx = (x0 + x1) / 2;
        var cy = (y0 + y1) / 2;

        // Compute start / end points in exact layer space
        var sx = cx, sy = y0, ex = cx, ey = y1;
        if (dir === 'left-right') {
          sx = x0; sy = cy; ex = x1; ey = cy;
        } else if (dir === 'diagonal') {
          sx = x0; sy = y0; ex = x1; ey = y1;
        } else if (dir === 'radial') {
          sx = cx; sy = cy; ex = x1; ey = cy;
        }

        if (useThree && fx.canAddProperty('ADBE 4ColorGradient')) {
          var g4 = fx.addProperty('ADBE 4ColorGradient');
          g4.name = 'EF_Grad_3Color';
          try {
            if (dir === 'left-right') {
              g4.property('ADBE 4ColorGradient-0001').setValue([x0, y0]);
              g4.property('ADBE 4ColorGradient-0002').setValue(c1);
              g4.property('ADBE 4ColorGradient-0003').setValue([cx, y0]);
              g4.property('ADBE 4ColorGradient-0004').setValue(c2);
              g4.property('ADBE 4ColorGradient-0005').setValue([x0, y1]);
              g4.property('ADBE 4ColorGradient-0006').setValue(c2);
              g4.property('ADBE 4ColorGradient-0007').setValue([x1, y1]);
              g4.property('ADBE 4ColorGradient-0008').setValue(c3);
            } else {
              // Top-to-Bottom / Diagonal rich 3-color blend
              g4.property('ADBE 4ColorGradient-0001').setValue([x0, y0]);
              g4.property('ADBE 4ColorGradient-0002').setValue(c1);
              g4.property('ADBE 4ColorGradient-0003').setValue([x1, y0]);
              g4.property('ADBE 4ColorGradient-0004').setValue(c2);
              g4.property('ADBE 4ColorGradient-0005').setValue([x0, y1]);
              g4.property('ADBE 4ColorGradient-0006').setValue(c2);
              g4.property('ADBE 4ColorGradient-0007').setValue([x1, y1]);
              g4.property('ADBE 4ColorGradient-0008').setValue(c3);
            }
            g4.property('ADBE 4ColorGradient-0009').setValue(18); // Crisp, vibrant blend
          } catch (g4Err) {}
        } else if (fx.canAddProperty('ADBE Ramp')) {
          var ramp = fx.addProperty('ADBE Ramp');
          ramp.name = 'EF_Grad_Ramp';
          try {
            ramp.property('ADBE Ramp-0001').setValue([sx, sy]);
            ramp.property('ADBE Ramp-0002').setValue(c1);
            ramp.property('ADBE Ramp-0003').setValue([ex, ey]);
            ramp.property('ADBE Ramp-0004').setValue(c2);
            ramp.property('ADBE Ramp-0005').setValue(dir === 'radial' ? 2 : 1);
            ramp.property('ADBE Ramp-0006').setValue(0.25);
          } catch (rpErr) {}
        }

        // Subtle crisp light top edge bevel (never washes out the fill!)
        if (addEdge && fx.canAddProperty('ADBE Bevel Alpha')) {
          var bev = fx.addProperty('ADBE Bevel Alpha');
          bev.name = 'EF_Grad_Bevel';
          try {
            bev.property('ADBE Bevel Alpha-0001').setValue(1.5);
            bev.property('ADBE Bevel Alpha-0002').setValue(-45);
            bev.property('ADBE Bevel Alpha-0003').setValue(c1);
            bev.property('ADBE Bevel Alpha-0004').setValue(0.32);
          } catch (bvErr) {}
        }

        // Restrained 2-stage glow scaled by Glow % (default 100%)
        if (addGlow && glowPct > 0 && fx.canAddProperty('ADBE Glo2')) {
          var gl1 = fx.addProperty('ADBE Glo2');
          gl1.name = 'EF_Grad_Glow_Core';
          try {
            gl1.property('ADBE Glo2-0002').setValue(180); // High threshold (0-255 scale)
            gl1.property('ADBE Glo2-0003').setValue(Math.round(18 * (0.4 + 0.6 * glowFactor)));
            gl1.property('ADBE Glo2-0004').setValue(Math.round(0.20 * glowFactor * 100) / 100);
          } catch (gl1Err) {}
          var gl2 = fx.addProperty('ADBE Glo2');
          gl2.name = 'EF_Grad_Glow_Soft';
          try {
            gl2.property('ADBE Glo2-0002').setValue(150);
            gl2.property('ADBE Glo2-0003').setValue(Math.round(75 * (0.4 + 0.6 * glowFactor)));
            gl2.property('ADBE Glo2-0004').setValue(Math.round(0.14 * glowFactor * 100) / 100);
          } catch (gl2Err) {}
        }

        // Subtle lift drop shadow
        if (addShadow && fx.canAddProperty('ADBE Drop Shadow')) {
          var ds = fx.addProperty('ADBE Drop Shadow');
          ds.name = 'EF_Grad_Shadow';
          try {
            ds.property('ADBE Drop Shadow-0002').setValue(135); // Opacity (0-255)
            ds.property('ADBE Drop Shadow-0003').setValue(180); // Direction
            ds.property('ADBE Drop Shadow-0004').setValue(5);   // Distance
            ds.property('ADBE Drop Shadow-0005').setValue(18);  // Softness
          } catch (dsErr) {}
        }

        applied++;
      }

      if (applied === 0) {
        return respond(false, 'applyTextGradient', 'Could not apply gradient to selected layer(s).');
      }
      return respond(true, 'applyTextGradient', 'Applied ' + (useThree ? '3-color' : '2-color') + ' gradient to ' + applied + ' layer(s).');
    } catch (e) {
      return respond(false, 'applyTextGradient', 'Text Gradient error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 11: Layer Inspector Pro (Full live viewer & editor)
   * Supports Transform (Pos X/Y, Scale, Rot, Opacity), Text, Shape Fill/Stroke,
   * Effect numeric/color properties, Text Animators, and Masks.
   * ─────────────────────────────────────────────────────────────────────────*/
  function rgb01ToHex(rgb) {
    if (!rgb || rgb.length < 3) return '#FFFFFF';
    function hx(v) {
      var n = Math.max(0, Math.min(255, Math.round(v * 255)));
      var s = n.toString(16).toUpperCase();
      return s.length < 2 ? '0' + s : s;
    }
    return '#' + hx(rgb[0]) + hx(rgb[1]) + hx(rgb[2]);
  }

  function cloneArr(a) {
    var r = [];
    for (var i = 0; i < a.length; i++) r.push(a[i]);
    return r;
  }

  function collectShapeStyles(group, pathSoFar, out) {
    if (!group || typeof group.numProperties !== 'number') return;
    for (var i = 1; i <= group.numProperties; i++) {
      var pr = group.property(i);
      if (!pr) continue;
      var curPath = cloneArr(pathSoFar);
      curPath.push(i);
      if (pr.matchName === 'ADBE Vector Graphic - Fill') {
        try {
          out.push({
            kind: 'fill',
            name: pr.name,
            path: curPath,
            color: rgb01ToHex(pr.property('ADBE Vector Fill Color').value),
            opacity: Math.round(Number(pr.property('ADBE Vector Fill Opacity').value))
          });
        } catch (fe) {}
      } else if (pr.matchName === 'ADBE Vector Graphic - Stroke') {
        try {
          out.push({
            kind: 'stroke',
            name: pr.name,
            path: curPath,
            color: rgb01ToHex(pr.property('ADBE Vector Stroke Color').value),
            width: Math.round(Number(pr.property('ADBE Vector Stroke Width').value) * 10) / 10,
            opacity: Math.round(Number(pr.property('ADBE Vector Stroke Opacity').value))
          });
        } catch (se) {}
      } else if (pr.propertyType === PropertyType.INDEXED_GROUP || pr.propertyType === PropertyType.NAMED_GROUP) {
        collectShapeStyles(pr, curPath, out);
      }
    }
  }

  function propByIndexPath(root, path) {
    var cur = root;
    for (var i = 0; i < path.length; i++) {
      if (!cur || typeof cur.property !== 'function') return null;
      cur = cur.property(path[i]);
    }
    return cur;
  }

  function collectEffectParams(fxProp) {
    var params = [];
    if (!fxProp || typeof fxProp.numProperties !== 'number') return params;
    var limit = Math.min(fxProp.numProperties, 10);
    for (var i = 1; i <= limit; i++) {
      var pr = fxProp.property(i);
      if (!pr || pr.propertyType !== PropertyType.PROPERTY) continue;
      try {
        if (pr.propertyValueType === PropertyValueType.OneD) {
          var val = Number(pr.value);
          if (!isNaN(val)) {
            params.push({ index: i, name: pr.name, kind: 'number', value: Math.round(val * 100) / 100 });
          }
        } else if (pr.propertyValueType === PropertyValueType.COLOR) {
          params.push({ index: i, name: pr.name, kind: 'color', value: rgb01ToHex(pr.value) });
        }
      } catch (pe) {}
    }
    return params;
  }

  EF.inspectSelectedLayer = function () {
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'inspectSelectedLayer', 'Open a composition first.');
    }
    if (!comp.selectedLayers || comp.selectedLayers.length === 0) {
      return respond(true, 'inspectSelectedLayer', 'No layer selected.', { hasLayer: false });
    }

    var lyr = comp.selectedLayers[0];
    var lyrType = 'AVLayer';
    if (lyr instanceof TextLayer) lyrType = 'TextLayer';
    else if (lyr instanceof ShapeLayer) lyrType = 'ShapeLayer';

    var tr = lyr.property('ADBE Transform Group');
    var transform = {
      posX: Math.round(comp.width / 2),
      posY: Math.round(comp.height / 2),
      opacity: 100,
      scaleX: 100,
      scaleY: 100,
      rotation: 0
    };
    if (tr) {
      try {
        var posP = tr.property('ADBE Position');
        if (posP && posP.dimensionsSeparated) {
          transform.posX = Math.round(Number(tr.property('ADBE Position_0').value) * 10) / 10;
          transform.posY = Math.round(Number(tr.property('ADBE Position_1').value) * 10) / 10;
        } else if (posP) {
          var pv = posP.value;
          transform.posX = Math.round(Number(pv[0]) * 10) / 10;
          transform.posY = Math.round(Number(pv[1]) * 10) / 10;
        }
      } catch (poE) {}
      try { transform.opacity = Math.round(Number(tr.property('ADBE Opacity').value) * 10) / 10; } catch (opE) {}
      try {
        var sc = tr.property('ADBE Scale').value;
        transform.scaleX = Math.round(Number(sc[0]) * 10) / 10;
        transform.scaleY = Math.round(Number(sc[1]) * 10) / 10;
      } catch (scE) {}
      try {
        var rp = tr.property('ADBE Rotate Z') || tr.property('ADBE Rotation');
        if (rp) transform.rotation = Math.round(Number(rp.value) * 10) / 10;
      } catch (rE) {}
    }

    var textInfo = null;
    var animators = [];
    if (lyr instanceof TextLayer) {
      try {
        var td = lyr.property('ADBE Text Properties').property('ADBE Text Document').value;
        textInfo = {
          content: String(td.text || ''),
          font: td.font ? String(td.font) : '',
          fontSize: Math.round(Number(td.fontSize) || 60),
          tracking: Math.round(Number(td.tracking) || 0),
          fillColor: td.applyFill ? rgb01ToHex(td.fillColor) : '#FFFFFF'
        };
      } catch (te) {}
      try {
        var anGroup = lyr.property('ADBE Text Properties').property('ADBE Text Animators');
        for (var ai = 1; ai <= anGroup.numProperties; ai++) {
          var an = anGroup.property(ai);
          animators.push({ index: ai, name: an.name, enabled: Boolean(an.enabled) });
        }
      } catch (ae) {}
    }

    var shapeStyles = [];
    if (lyr instanceof ShapeLayer) {
      try {
        collectShapeStyles(lyr.property('ADBE Root Vectors Group'), [], shapeStyles);
      } catch (shE) {}
    }

    var effects = [];
    try {
      var fxGroup = lyr.property('ADBE Effect Parade');
      if (fxGroup) {
        for (var fi = 1; fi <= fxGroup.numProperties; fi++) {
          var fxp = fxGroup.property(fi);
          effects.push({
            index: fi,
            name: fxp.name,
            matchName: fxp.matchName,
            enabled: Boolean(fxp.enabled),
            params: collectEffectParams(fxp)
          });
        }
      }
    } catch (fxe) {}

    var masks = [];
    try {
      var mkGroup = lyr.property('ADBE Mask Parade');
      if (mkGroup) {
        for (var mi = 1; mi <= mkGroup.numProperties; mi++) {
          var mk = mkGroup.property(mi);
          masks.push({
            index: mi,
            name: mk.name,
            inverted: Boolean(mk.inverted)
          });
        }
      }
    } catch (mke) {}

    return respond(true, 'inspectSelectedLayer', 'Loaded "' + lyr.name + '".', {
      hasLayer: true,
      index: lyr.index,
      id: lyr.id || lyr.index,
      name: lyr.name,
      type: lyrType,
      enabled: Boolean(lyr.enabled),
      inPoint: Math.round(lyr.inPoint * 100) / 100,
      outPoint: Math.round(lyr.outPoint * 100) / 100,
      parentName: lyr.parent ? lyr.parent.name : null,
      transform: transform,
      text: textInfo,
      shapeStyles: shapeStyles,
      effects: effects,
      animators: animators,
      masks: masks
    });
  };

  EF.updateLayerProperty = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) return respond(false, 'updateLayerProperty', 'Open a composition first.');
    if (!comp.selectedLayers || comp.selectedLayers.length === 0) {
      return respond(false, 'updateLayerProperty', 'Select a layer first.');
    }

    var lyr = comp.selectedLayers[0];
    if (lyr.locked) return respond(false, 'updateLayerProperty', 'Layer is locked.');

    var action = String(p.action || '');
    app.beginUndoGroup('EditFlow: Inspector Edit');
    try {
      var tr = lyr.property('ADBE Transform Group');
      var t = comp.time;

      if (action === 'set-enabled') {
        lyr.enabled = Boolean(p.value);
      } else if (action === 'set-pos-x' && tr) {
        var posPropX = tr.property('ADBE Position');
        var nx = Number(p.value);
        if (posPropX.dimensionsSeparated) {
          var p0 = tr.property('ADBE Position_0');
          if (p0.numKeys > 0) p0.setValueAtTime(t, nx); else p0.setValue(nx);
        } else {
          var vx = posPropX.valueAtTime(t, false);
          var outX = vx.length >= 3 ? [nx, vx[1], vx[2]] : [nx, vx[1]];
          if (posPropX.numKeys > 0) posPropX.setValueAtTime(t, outX); else posPropX.setValue(outX);
        }
      } else if (action === 'set-pos-y' && tr) {
        var posPropY = tr.property('ADBE Position');
        var ny = Number(p.value);
        if (posPropY.dimensionsSeparated) {
          var p1 = tr.property('ADBE Position_1');
          if (p1.numKeys > 0) p1.setValueAtTime(t, ny); else p1.setValue(ny);
        } else {
          var vy = posPropY.valueAtTime(t, false);
          var outY = vy.length >= 3 ? [vy[0], ny, vy[2]] : [vy[0], ny];
          if (posPropY.numKeys > 0) posPropY.setValueAtTime(t, outY); else posPropY.setValue(outY);
        }
      } else if (action === 'set-opacity' && tr) {
        var opP = tr.property('ADBE Opacity');
        var opV = Math.max(0, Math.min(100, Number(p.value)));
        if (opP.numKeys > 0) opP.setValueAtTime(t, opV); else opP.setValue(opV);
      } else if (action === 'set-scale' && tr) {
        var scP = tr.property('ADBE Scale');
        var sv = Number(p.value);
        var scVal = scP.value.length >= 3 ? [sv, sv, scP.value[2]] : [sv, sv];
        if (scP.numKeys > 0) scP.setValueAtTime(t, scVal); else scP.setValue(scVal);
      } else if (action === 'set-rotation' && tr) {
        var rp = tr.property('ADBE Rotate Z') || tr.property('ADBE Rotation');
        var rv = Number(p.value);
        if (rp) { if (rp.numKeys > 0) rp.setValueAtTime(t, rv); else rp.setValue(rv); }
      } else if (action === 'set-text-content' && lyr instanceof TextLayer) {
        var tp1 = lyr.property('ADBE Text Properties').property('ADBE Text Document');
        var d1 = tp1.value; d1.text = String(p.value || ''); tp1.setValue(d1);
      } else if (action === 'set-text-color' && lyr instanceof TextLayer) {
        var tp2 = lyr.property('ADBE Text Properties').property('ADBE Text Document');
        var d2 = tp2.value; d2.applyFill = true; d2.fillColor = hexToRgb01(p.value); tp2.setValue(d2);
      } else if (action === 'set-text-size' && lyr instanceof TextLayer) {
        var tp3 = lyr.property('ADBE Text Properties').property('ADBE Text Document');
        var d3 = tp3.value; d3.fontSize = Math.max(4, Number(p.value) || 60); tp3.setValue(d3);
      } else if (action === 'set-text-tracking' && lyr instanceof TextLayer) {
        var tp4 = lyr.property('ADBE Text Properties').property('ADBE Text Document');
        var d4 = tp4.value; d4.tracking = Number(p.value) || 0; tp4.setValue(d4);
      } else if (action === 'set-shape-color' && lyr instanceof ShapeLayer && p.path) {
        var grpC = propByIndexPath(lyr.property('ADBE Root Vectors Group'), p.path);
        if (grpC) {
          var colP = grpC.property('ADBE Vector Fill Color') || grpC.property('ADBE Vector Stroke Color');
          if (colP) {
            var colV = hexToRgb01(p.value);
            if (colP.numKeys > 0) colP.setValueAtTime(t, colV); else colP.setValue(colV);
          }
        }
      } else if (action === 'set-shape-opacity' && lyr instanceof ShapeLayer && p.path) {
        var grpO = propByIndexPath(lyr.property('ADBE Root Vectors Group'), p.path);
        if (grpO) {
          var oP = grpO.property('ADBE Vector Fill Opacity') || grpO.property('ADBE Vector Stroke Opacity');
          if (oP) {
            var oV = Math.max(0, Math.min(100, Number(p.value)));
            if (oP.numKeys > 0) oP.setValueAtTime(t, oV); else oP.setValue(oV);
          }
        }
      } else if (action === 'set-shape-width' && lyr instanceof ShapeLayer && p.path) {
        var grpW = propByIndexPath(lyr.property('ADBE Root Vectors Group'), p.path);
        if (grpW) {
          var wP = grpW.property('ADBE Vector Stroke Width');
          if (wP) {
            var wV = Math.max(0, Number(p.value));
            if (wP.numKeys > 0) wP.setValueAtTime(t, wV); else wP.setValue(wV);
          }
        }
      } else if (action === 'set-effect-param') {
        var fxGP = lyr.property('ADBE Effect Parade');
        if (fxGP && p.index >= 1 && p.index <= fxGP.numProperties) {
          var targetFx = fxGP.property(p.index);
          if (targetFx && p.paramIndex >= 1 && p.paramIndex <= targetFx.numProperties) {
            var ep = targetFx.property(p.paramIndex);
            if (ep.propertyValueType === PropertyValueType.COLOR) {
              var ecV = hexToRgb01(p.value);
              if (ep.numKeys > 0) ep.setValueAtTime(t, ecV); else ep.setValue(ecV);
            } else {
              var ev = Number(p.value);
              if (ep.numKeys > 0) ep.setValueAtTime(t, ev); else ep.setValue(ev);
            }
          }
        }
      } else if (action === 'toggle-effect') {
        var fxG = lyr.property('ADBE Effect Parade');
        if (fxG && p.index >= 1 && p.index <= fxG.numProperties) {
          fxG.property(p.index).enabled = !fxG.property(p.index).enabled;
        }
      } else if (action === 'remove-effect') {
        var fxG2 = lyr.property('ADBE Effect Parade');
        if (fxG2 && p.index >= 1 && p.index <= fxG2.numProperties) {
          fxG2.property(p.index).remove();
        }
      } else if (action === 'toggle-animator' && lyr instanceof TextLayer) {
        var anG = lyr.property('ADBE Text Properties').property('ADBE Text Animators');
        if (anG && p.index >= 1 && p.index <= anG.numProperties) {
          anG.property(p.index).enabled = !anG.property(p.index).enabled;
        }
      } else if (action === 'remove-animator' && lyr instanceof TextLayer) {
        var anG2 = lyr.property('ADBE Text Properties').property('ADBE Text Animators');
        if (anG2 && p.index >= 1 && p.index <= anG2.numProperties) {
          anG2.property(p.index).remove();
        }
      } else if (action === 'toggle-mask-inverted') {
        var mkG = lyr.property('ADBE Mask Parade');
        if (mkG && p.index >= 1 && p.index <= mkG.numProperties) {
          mkG.property(p.index).inverted = !mkG.property(p.index).inverted;
        }
      } else {
        return respond(false, 'updateLayerProperty', 'Unknown action: ' + action);
      }

      return respond(true, 'updateLayerProperty', 'Updated "' + lyr.name + '".');
    } catch (e) {
      return respond(false, 'updateLayerProperty', 'Update error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 12: Layer Graph (Parent / Track Matte / Expression Node Connections)
   * ─────────────────────────────────────────────────────────────────────────*/
  function findLayerExprRefs(propGroup, nameToIdx, srcIdx, edgeMap, edges) {
    if (!propGroup || typeof propGroup.numProperties !== 'number') return;
    for (var i = 1; i <= propGroup.numProperties; i++) {
      var p = propGroup.property(i);
      if (!p) continue;
      if (p.propertyType === PropertyType.PROPERTY) {
        if (p.expressionEnabled && p.expression && p.expression.indexOf('layer(') !== -1) {
          var re = /layer\(\s*["']([^"']+)["']\s*\)/g;
          var m;
          while ((m = re.exec(p.expression)) !== null) {
            var targetName = m[1];
            var targetIdx = nameToIdx[targetName];
            if (targetIdx && targetIdx !== srcIdx) {
              var ek = srcIdx + '->' + targetIdx + ':expr';
              if (!edgeMap[ek]) {
                edgeMap[ek] = true;
                edges.push({ from: srcIdx, to: targetIdx, kind: 'expr' });
              }
            }
          }
        }
      } else if (p.propertyType === PropertyType.INDEXED_GROUP || p.propertyType === PropertyType.NAMED_GROUP) {
        findLayerExprRefs(p, nameToIdx, srcIdx, edgeMap, edges);
      }
    }
  }

  EF.getLayerGraph = function () {
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'getLayerGraph', 'Open a composition first.');
    }

    var nodes = [];
    var edges = [];
    var edgeMap = {};
    var nameToIdx = {};

    for (var i = 1; i <= comp.numLayers; i++) {
      var lyr = comp.layer(i);
      var lType = 'AV';
      if (lyr instanceof TextLayer) lType = 'Text';
      else if (lyr instanceof ShapeLayer) lType = 'Shape';
      else if (lyr.nullLayer) lType = 'Null';
      else if (lyr.adjustmentLayer) lType = 'Adj';

      if (!nameToIdx[lyr.name]) nameToIdx[lyr.name] = lyr.index;
      nodes.push({
        index: lyr.index,
        name: lyr.name,
        type: lType,
        selected: Boolean(lyr.selected),
        enabled: Boolean(lyr.enabled)
      });
    }

    for (var j = 1; j <= comp.numLayers; j++) {
      var l = comp.layer(j);
      // 1. Parent & Link
      if (l.parent) {
        var pk = l.index + '->' + l.parent.index + ':parent';
        if (!edgeMap[pk]) {
          edgeMap[pk] = true;
          edges.push({ from: l.index, to: l.parent.index, kind: 'parent' });
        }
      }
      // 2. Track Matte (AE 23+ trackMatteLayer)
      try {
        if (l.hasTrackMatte && l.trackMatteLayer) {
          var mk = l.index + '->' + l.trackMatteLayer.index + ':matte';
          if (!edgeMap[mk]) {
            edgeMap[mk] = true;
            edges.push({ from: l.index, to: l.trackMatteLayer.index, kind: 'matte' });
          }
        }
      } catch (mtErr) {}
      // 3. Expression references (Transform + Effects)
      try {
        findLayerExprRefs(l.property('ADBE Transform Group'), nameToIdx, l.index, edgeMap, edges);
      } catch (ex1) {}
      try {
        findLayerExprRefs(l.property('ADBE Effect Parade'), nameToIdx, l.index, edgeMap, edges);
      } catch (ex2) {}
    }

    return respond(true, 'getLayerGraph', 'Found ' + edges.length + ' connection(s).', {
      compName: comp.name,
      nodes: nodes,
      edges: edges
    });
  };

  EF.selectLayerByIndex = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) return respond(false, 'selectLayerByIndex', 'Open a composition first.');
    var idx = Number(p.index);
    if (!idx || idx < 1 || idx > comp.numLayers) {
      return respond(false, 'selectLayerByIndex', 'Invalid layer index.');
    }
    try {
      for (var i = 1; i <= comp.numLayers; i++) {
        comp.layer(i).selected = false;
      }
      var target = comp.layer(idx);
      target.selected = true;
      return respond(true, 'selectLayerByIndex', 'Selected #' + idx + ' "' + target.name + '".');
    } catch (e) {
      return respond(false, 'selectLayerByIndex', 'Select error: ' + e.toString(), null, e.toString());
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 13: Number Counter Animation (Slider + Source Text Expression)
   * ─────────────────────────────────────────────────────────────────────────*/
  function jsEscapeStr(s) {
    return String(s || '')
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r/g, '')
      .replace(/\n/g, '');
  }

  EF.applyNumberCounter = function (raw) {
    var p = parsePayload(raw);
    var comp = getActiveComp();
    if (!comp) {
      return respond(false, 'applyNumberCounter', 'Open a composition first.');
    }

    var startVal = (typeof p.startValue === 'number' && !isNaN(p.startValue)) ? p.startValue : 0;
    var endVal = (typeof p.endValue === 'number' && !isNaN(p.endValue)) ? p.endValue : 100;
    var durationMode = String(p.durationMode || 'custom');
    var durationSec = (typeof p.durationSec === 'number' && p.durationSec > 0.05) ? p.durationSec : 1.5;
    var decimals = Math.max(0, Math.min(4, Math.floor(Number(p.decimals) || 0)));
    var useCommas = Boolean(p.useCommas);
    var prefix = String(p.prefix || '');
    var suffix = String(p.suffix || '');
    var easing = String(p.easing || 'ease-out');

    app.beginUndoGroup('EditFlow: Number Counter');
    try {
      var lyr = null;
      var createdNew = false;

      if (comp.selectedLayers && comp.selectedLayers.length > 0 && (comp.selectedLayers[0] instanceof TextLayer)) {
        lyr = comp.selectedLayers[0];
      } else {
        lyr = comp.layers.addText(prefix + String(startVal) + suffix);
        lyr.name = 'Counter ' + startVal + '->' + endVal;
        var docProp = lyr.property('ADBE Text Properties').property('ADBE Text Document');
        var doc = docProp.value;
        doc.fontSize = Math.round(comp.width * 0.11);
        doc.fillColor = [0.96, 0.96, 0.96];
        doc.justification = ParagraphJustification.CENTER_JUSTIFY;
        docProp.setValue(doc);
        var tr = lyr.property('ADBE Transform Group');
        tr.property('ADBE Position').setValue([comp.width / 2, comp.height / 2]);
        createdNew = true;
      }

      if (lyr.locked) {
        return respond(false, 'applyNumberCounter', 'Selected Text layer is locked.');
      }

      // Compute start & end time
      var t0 = comp.time;
      var t1 = t0 + durationSec;
      if (durationMode === 'layer') {
        t0 = lyr.inPoint;
        t1 = lyr.outPoint;
        if (t1 <= t0) t1 = t0 + durationSec;
      }

      // Reuse or create Slider Control named EF_Counter
      var fx = lyr.property('ADBE Effect Parade');
      var sliderFx = null;
      if (fx) {
        for (var fi = 1; fi <= fx.numProperties; fi++) {
          if (fx.property(fi).name === 'EF_Counter') {
            sliderFx = fx.property(fi);
            break;
          }
        }
        if (!sliderFx) {
          sliderFx = fx.addProperty('ADBE Slider Control');
          sliderFx.name = 'EF_Counter';
        }
      }
      if (!sliderFx) {
        return respond(false, 'applyNumberCounter', 'Could not add Slider Control.');
      }

      var sliderProp = sliderFx.property('ADBE Slider Control-0001');
      // Remove any existing keyframes on EF_Counter before applying
      while (sliderProp.numKeys > 0) {
        sliderProp.removeKey(1);
      }

      sliderProp.setValueAtTime(t0, startVal);
      sliderProp.setValueAtTime(t1, endVal);

      if (easing === 'linear') {
        sliderProp.setInterpolationTypeAtKey(1, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
        sliderProp.setInterpolationTypeAtKey(2, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
      } else if (easing === 'ease-in-out') {
        var eIn = new KeyframeEase(0, 75);
        var eOut = new KeyframeEase(0, 75);
        sliderProp.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
        sliderProp.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
        sliderProp.setTemporalEaseAtKey(1, [new KeyframeEase(0, 33)], [eOut]);
        sliderProp.setTemporalEaseAtKey(2, [eIn], [new KeyframeEase(0, 33)]);
      } else {
        // ease-out: snappy start, smooth settle onto the target number
        sliderProp.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
        sliderProp.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
        sliderProp.setTemporalEaseAtKey(1, [new KeyframeEase(0, 33)], [new KeyframeEase(0, 20)]);
        sliderProp.setTemporalEaseAtKey(2, [new KeyframeEase(0, 88)], [new KeyframeEase(0, 33)]);
      }

      // ES3-safe Source Text expression
      var exprLines = [
        'var v = effect("EF_Counter")("Slider");',
        'var neg = v < 0 ? "-" : "";',
        'var absV = Math.abs(v);',
        'var s = absV.toFixed(' + decimals + ');',
        useCommas
          ? 'var parts = s.split("."); parts[0] = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); s = parts.join(".");'
          : '',
        'neg + "' + jsEscapeStr(prefix) + '" + s + "' + jsEscapeStr(suffix) + '";'
      ];
      var srcText = lyr.property('ADBE Text Properties').property('ADBE Text Document');
      srcText.expression = exprLines.join('\n');

      var durLabel = (Math.round((t1 - t0) * 100) / 100) + 's';
      var actionNote = createdNew ? 'Created "' + lyr.name + '"' : 'Updated "' + lyr.name + '"';
      return respond(
        true,
        'applyNumberCounter',
        actionNote + ': ' + prefix + startVal + suffix + ' → ' + prefix + endVal + suffix + ' (' + durLabel + ').'
      );
    } catch (e) {
      return respond(false, 'applyNumberCounter', 'Counter error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Module 14: Motion Recipe (JSON Code -> Native Editable AE Animation)
   * Types: stat-card, bullet-list, highlight-box, progress-bar, chapter-title
   * ─────────────────────────────────────────────────────────────────────────*/
  function efEaseOut(prop, t0, v0, t1, v1) {
    prop.setValueAtTime(t0, v0);
    prop.setValueAtTime(t1, v1);
    try {
      prop.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
      prop.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
      var dims = 1;
      if (prop.propertyValueType === PropertyValueType.ThreeD || prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL) {
        dims = (prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL) ? 1 : 3;
      } else if (prop.propertyValueType === PropertyValueType.TwoD) {
        dims = 2;
      }
      var outArr = [];
      var inArr = [];
      for (var d = 0; d < dims; d++) {
        outArr.push(new KeyframeEase(0, 22));
        inArr.push(new KeyframeEase(0, 86));
      }
      prop.setTemporalEaseAtKey(1, outArr, outArr);
      prop.setTemporalEaseAtKey(2, inArr, inArr);
    } catch (eErr) {}
  }

  function efCenterText(lyr, text, size, rgb, justify) {
    var dp = lyr.property('ADBE Text Properties').property('ADBE Text Document');
    var td = dp.value;
    td.text = String(text || '');
    td.fontSize = size;
    td.fillColor = rgb;
    td.applyFill = true;
    td.justification = justify || ParagraphJustification.CENTER_JUSTIFY;
    dp.setValue(td);
  }

  function efMakeRectLayer(comp, name, w, h, roundness, fillRgb, strokeRgb, strokeW, t0, t1, cx, cy) {
    var s = comp.layers.addShape();
    s.name = name;
    var g = s.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group');
    var c = g.property('ADBE Vectors Group');
    var r = c.addProperty('ADBE Vector Shape - Rect');
    r.property('ADBE Vector Rect Size').setValue([w, h]);
    r.property('ADBE Vector Rect Roundness').setValue(roundness);
    if (fillRgb) {
      var f = c.addProperty('ADBE Vector Graphic - Fill');
      f.property('ADBE Vector Fill Color').setValue(fillRgb);
    }
    if (strokeRgb && strokeW > 0) {
      var st = c.addProperty('ADBE Vector Graphic - Stroke');
      st.property('ADBE Vector Stroke Color').setValue(strokeRgb);
      st.property('ADBE Vector Stroke Width').setValue(strokeW);
    }
    var tr = s.property('ADBE Transform Group');
    tr.property('ADBE Anchor Point').setValue([0, 0]);
    tr.property('ADBE Position').setValue([cx, cy]);
    s.inPoint = t0;
    s.outPoint = t1;
    return s;
  }

  EF.runMotionRecipe = function (raw) {
    var p = parsePayload(raw);
    var rec = p && p.recipe ? p.recipe : p;
    var comp = getActiveComp();
    if (!comp) return respond(false, 'runMotionRecipe', 'Open a composition first.');
    if (!rec || !rec.type) return respond(false, 'runMotionRecipe', 'Recipe missing "type".');

    var type = String(rec.type);
    var t0 = comp.time;
    var dur = (typeof rec.duration === 'number' && rec.duration >= 0.3) ? rec.duration : 2.5;
    var t1 = t0 + dur;
    var cx = comp.width / 2;
    var cy = comp.height / 2;
    var refW = Math.min(comp.width, comp.height);
    var u = refW / 1080; // scale factor so recipes fit both 16:9 and 9:16 cleanly
    var accent = hexToRgb01(rec.color || '#4ADE80');
    var bg = hexToRgb01(rec.bgColor || '#0F131A');
    var txtRgb = hexToRgb01(rec.textColor || '#F5F5F5');
    var created = 0;

    app.beginUndoGroup('EditFlow: Motion Recipe (' + type + ')');
    try {
      if (type === 'stat-card') {
        var cardW = Math.round(620 * u);
        var cardH = Math.round(230 * u);
        var card = efMakeRectLayer(comp, 'EF_StatCard_BG', cardW, cardH, Math.round(26 * u), bg, accent, Math.max(2, Math.round(3 * u)), t0, t1, cx, cy);
        efEaseOut(card.property('ADBE Transform Group').property('ADBE Scale'), t0, [85, 85, 100], t0 + 0.45, [100, 100, 100]);
        efEaseOut(card.property('ADBE Transform Group').property('ADBE Opacity'), t0, 0, t0 + 0.28, 100);
        created++;

        var bar = efMakeRectLayer(comp, 'EF_StatCard_Accent', Math.round(110 * u), Math.round(6 * u), 3, accent, null, 0, t0, t1, cx, cy + Math.round(78 * u));
        efEaseOut(bar.property('ADBE Transform Group').property('ADBE Scale'), t0 + 0.15, [0, 100, 100], t0 + 0.65, [100, 100, 100]);
        created++;

        var fromV = (typeof rec.from === 'number') ? rec.from : 0;
        var toV = (typeof rec.to === 'number') ? rec.to : 100;
        var pref = String(rec.prefix || '');
        var suff = String(rec.suffix || '');
        var numL = comp.layers.addText(pref + fromV + suff);
        numL.name = 'EF_StatCard_Number';
        efCenterText(numL, pref + fromV + suff, Math.round(92 * u), accent, ParagraphJustification.CENTER_JUSTIFY);
        numL.property('ADBE Transform Group').property('ADBE Position').setValue([cx, cy + Math.round(2 * u)]);
        numL.inPoint = t0; numL.outPoint = t1;
        var slFx = numL.property('ADBE Effect Parade').addProperty('ADBE Slider Control');
        slFx.name = 'EF_Counter';
        efEaseOut(slFx.property('ADBE Slider Control-0001'), t0 + 0.1, fromV, t0 + Math.min(dur * 0.75, 1.8), toV);
        var expr = 'var v = Math.round(effect("EF_Counter")("Slider")); var s = String(Math.abs(v)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); (v<0?"-":"") + "' + jsEscapeStr(pref) + '" + s + "' + jsEscapeStr(suff) + '";';
        numL.property('ADBE Text Properties').property('ADBE Text Document').expression = expr;
        created++;

        var lbl = comp.layers.addText(String(rec.label || 'STAT'));
        lbl.name = 'EF_StatCard_Label';
        efCenterText(lbl, String(rec.label || 'STAT'), Math.round(30 * u), txtRgb, ParagraphJustification.CENTER_JUSTIFY);
        lbl.property('ADBE Transform Group').property('ADBE Position').setValue([cx, cy + Math.round(52 * u)]);
        lbl.inPoint = t0; lbl.outPoint = t1;
        efEaseOut(lbl.property('ADBE Transform Group').property('ADBE Opacity'), t0 + 0.2, 0, t0 + 0.55, 90);
        created++;
      } else if (type === 'bullet-list') {
        var items = (rec.items && rec.items.length > 0) ? rec.items : ['Point 1', 'Point 2', 'Point 3'];
        var stepY = Math.round(96 * u);
        var startY = cy - ((items.length - 1) * stepY) / 2;
        var leftX = cx - Math.round(240 * u);

        for (var i = 0; i < items.length; i++) {
          var bt = t0 + i * 0.35;
          var by = startY + i * stepY;
          var dot = comp.layers.addShape();
          dot.name = 'EF_Bullet_Dot_' + (i + 1);
          var dc = dot.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').property('ADBE Vectors Group');
          var ell = dc.addProperty('ADBE Vector Shape - Ellipse');
          ell.property('ADBE Vector Ellipse Size').setValue([Math.round(22 * u), Math.round(22 * u)]);
          dc.addProperty('ADBE Vector Graphic - Fill').property('ADBE Vector Fill Color').setValue(accent);
          var dtr = dot.property('ADBE Transform Group');
          dtr.property('ADBE Position').setValue([leftX, by]);
          efEaseOut(dtr.property('ADBE Scale'), bt, [0, 0, 100], bt + 0.35, [100, 100, 100]);
          dot.inPoint = bt; dot.outPoint = t1;
          created++;

          var tl = comp.layers.addText(String(items[i]));
          tl.name = 'EF_Bullet_Text_' + (i + 1);
          efCenterText(tl, String(items[i]), Math.round(52 * u), txtRgb, ParagraphJustification.LEFT_JUSTIFY);
          var ttr = tl.property('ADBE Transform Group');
          efEaseOut(ttr.property('ADBE Position'), bt, [leftX + Math.round(105 * u), by + Math.round(18 * u)], bt + 0.45, [leftX + Math.round(40 * u), by + Math.round(18 * u)]);
          efEaseOut(ttr.property('ADBE Opacity'), bt, 0, bt + 0.35, 100);
          tl.inPoint = bt; tl.outPoint = t1;
          created++;
        }
      } else if (type === 'highlight-box') {
        var hText = String(rec.text || 'Highlighted point');
        var tLayer = comp.layers.addText(hText);
        tLayer.name = 'EF_Highlight_Text';
        efCenterText(tLayer, hText, Math.round(62 * u), txtRgb, ParagraphJustification.CENTER_JUSTIFY);
        tLayer.property('ADBE Transform Group').property('ADBE Position').setValue([cx, cy + Math.round(20 * u)]);
        tLayer.inPoint = t0; tLayer.outPoint = t1;

        var rect = tLayer.sourceRectAtTime(t0, false);
        var boxW = Math.round((rect.width || 480) + 70 * u);
        var boxH = Math.round((rect.height || 80) + 34 * u);
        var hBox = efMakeRectLayer(comp, 'EF_Highlight_Swipe', boxW, boxH, Math.round(14 * u), accent, null, 0, t0, t1, cx, cy);
        var htr = hBox.property('ADBE Transform Group');
        // Anchor left edge so it wipes cleanly left -> right
        htr.property('ADBE Anchor Point').setValue([-boxW / 2, 0]);
        htr.property('ADBE Position').setValue([cx - boxW / 2, cy]);
        efEaseOut(htr.property('ADBE Scale'), t0, [0, 100, 100], t0 + 0.55, [100, 100, 100]);
        hBox.moveAfter(tLayer);
        efEaseOut(tLayer.property('ADBE Transform Group').property('ADBE Opacity'), t0 + 0.08, 0, t0 + 0.35, 100);
        created += 2;
      } else if (type === 'progress-bar') {
        var pct = (typeof rec.percent === 'number') ? Math.max(0, Math.min(100, rec.percent)) : 75;
        var trackW = Math.round(700 * u);
        var trackH = Math.round(34 * u);
        var track = efMakeRectLayer(comp, 'EF_Bar_Track', trackW, trackH, Math.round(17 * u), bg, null, 0, t0, t1, cx, cy);
        created++;

        var fillW = Math.max(trackH, Math.round(trackW * (pct / 100)));
        var fillBar = efMakeRectLayer(comp, 'EF_Bar_Fill', fillW, trackH, Math.round(17 * u), accent, null, 0, t0, t1, cx, cy);
        var ftr = fillBar.property('ADBE Transform Group');
        ftr.property('ADBE Anchor Point').setValue([-fillW / 2, 0]);
        ftr.property('ADBE Position').setValue([cx - trackW / 2, cy]);
        efEaseOut(ftr.property('ADBE Scale'), t0 + 0.1, [0, 100, 100], t0 + Math.min(dur * 0.7, 1.4), [100, 100, 100]);
        created++;

        var bLbl = comp.layers.addText(String(rec.label || 'PROGRESS'));
        bLbl.name = 'EF_Bar_Label';
        efCenterText(bLbl, String(rec.label || 'PROGRESS'), Math.round(32 * u), txtRgb, ParagraphJustification.LEFT_JUSTIFY);
        bLbl.property('ADBE Transform Group').property('ADBE Position').setValue([cx - trackW / 2, cy - Math.round(36 * u)]);
        bLbl.inPoint = t0; bLbl.outPoint = t1;
        created++;

        var pctL = comp.layers.addText('0%');
        pctL.name = 'EF_Bar_Percent';
        efCenterText(pctL, '0%', Math.round(40 * u), accent, ParagraphJustification.RIGHT_JUSTIFY);
        pctL.property('ADBE Transform Group').property('ADBE Position').setValue([cx + trackW / 2, cy - Math.round(34 * u)]);
        pctL.inPoint = t0; pctL.outPoint = t1;
        var pSl = pctL.property('ADBE Effect Parade').addProperty('ADBE Slider Control');
        pSl.name = 'EF_Counter';
        efEaseOut(pSl.property('ADBE Slider Control-0001'), t0 + 0.1, 0, t0 + Math.min(dur * 0.7, 1.4), pct);
        pctL.property('ADBE Text Properties').property('ADBE Text Document').expression = 'Math.round(effect("EF_Counter")("Slider")) + "%";';
        created++;
      } else if (type === 'chapter-title') {
        var line = efMakeRectLayer(comp, 'EF_Chapter_Line', Math.round(420 * u), Math.max(3, Math.round(5 * u)), 3, accent, null, 0, t0, t1, cx, cy + Math.round(48 * u));
        efEaseOut(line.property('ADBE Transform Group').property('ADBE Scale'), t0 + 0.1, [0, 100, 100], t0 + 0.65, [100, 100, 100]);
        created++;

        var kick = comp.layers.addText(String(rec.kicker || 'CHAPTER'));
        kick.name = 'EF_Chapter_Kicker';
        efCenterText(kick, String(rec.kicker || 'CHAPTER'), Math.round(30 * u), accent, ParagraphJustification.CENTER_JUSTIFY);
        var ktr = kick.property('ADBE Transform Group');
        efEaseOut(ktr.property('ADBE Position'), t0, [cx, cy - Math.round(36 * u)], t0 + 0.45, [cx, cy - Math.round(62 * u)]);
        efEaseOut(ktr.property('ADBE Opacity'), t0, 0, t0 + 0.35, 100);
        kick.inPoint = t0; kick.outPoint = t1;
        created++;

        var chTitle = comp.layers.addText(String(rec.title || 'CHAPTER TITLE'));
        chTitle.name = 'EF_Chapter_Title';
        efCenterText(chTitle, String(rec.title || 'CHAPTER TITLE'), Math.round(78 * u), txtRgb, ParagraphJustification.CENTER_JUSTIFY);
        var ctr = chTitle.property('ADBE Transform Group');
        efEaseOut(ctr.property('ADBE Position'), t0 + 0.08, [cx, cy + Math.round(38 * u)], t0 + 0.55, [cx, cy + Math.round(12 * u)]);
        efEaseOut(ctr.property('ADBE Opacity'), t0 + 0.08, 0, t0 + 0.4, 100);
        chTitle.inPoint = t0; chTitle.outPoint = t1;
        created++;
      } else {
        return respond(false, 'runMotionRecipe', 'Unsupported recipe type: ' + type);
      }

      return respond(true, 'runMotionRecipe', 'Built "' + type + '" (' + created + ' layers, ' + dur + 's).', { layers: created });
    } catch (e) {
      return respond(false, 'runMotionRecipe', 'Motion Recipe error: ' + e.toString(), null, e.toString());
    } finally {
      app.endUndoGroup();
    }
  };
})(EditFlow);
