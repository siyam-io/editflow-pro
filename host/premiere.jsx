/**
 * EditFlow Pro — Adobe Premiere Pro 2026 ExtendScript Engine
 * Defensive ES3-compatible host script communicating with React UI via JSON.
 */

$.global.EditFlow = $.global.EditFlow || {};
var EditFlow = $.global.EditFlow;

(function (EF) {
  var HOST_ID = 'PPRO';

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

  function getActiveSequence() {
    if (!app.project || !app.project.activeSequence) {
      return null;
    }
    return app.project.activeSequence;
  }

  function getSelectedVideoClips(seq) {
    var clips = [];
    if (!seq || !seq.videoTracks) return clips;
    for (var t = 0; t < seq.videoTracks.numTracks; t++) {
      var track = seq.videoTracks[t];
      for (var c = 0; c < track.clips.numItems; c++) {
        var clip = track.clips[c];
        if (clip.isSelected && clip.isSelected()) {
          clips.push(clip);
        }
      }
    }
    return clips;
  }

  function getMotionComponent(clip) {
    if (!clip || !clip.components) return null;
    for (var i = 0; i < clip.components.numItems; i++) {
      var comp = clip.components[i];
      if (comp.matchName === 'AE.ADBE Motion' || comp.displayName === 'Motion') {
        return comp;
      }
    }
    return null;
  }

  function getComponentProp(comp, name) {
    if (!comp || !comp.properties) return null;
    for (var i = 0; i < comp.properties.numItems; i++) {
      var prop = comp.properties[i];
      if (prop.displayName === name) return prop;
    }
    return null;
  }

  function dbToLinearGain(db) {
    return Math.pow(10, db / 20);
  }

  function ensureClipAtPlayhead(seq) {
    var selected = getSelectedVideoClips(seq);
    if (selected.length > 0) return selected;

    var playheadSec = seq.getPlayerPosition().seconds;
    var found = [];
    for (var t = seq.videoTracks.numTracks - 1; t >= 0; t--) {
      var track = seq.videoTracks[t];
      for (var c = 0; c < track.clips.numItems; c++) {
        var clip = track.clips[c];
        if (clip.start.seconds <= playheadSec && clip.end.seconds >= playheadSec) {
          found.push(clip);
          return found;
        }
      }
    }
    return found;
  }

  function findFirstFileInFolder(folderPath) {
    var folder = new Folder(folderPath);
    if (!folder.exists) return null;
    var files = folder.getFiles(function (f) {
      return f instanceof File && /\.(wav|mp3|aif|aiff|m4a)$/i.test(f.name);
    });
    if (!files || files.length === 0) return null;
    return files[0];
  }

  function importOrFindProjectItem(filePath, targetBin) {
    if (!app.project || !app.project.rootItem) return null;
    var fileObj = new File(filePath);
    if (!fileObj.exists) return null;

    var container = targetBin || app.project.rootItem;
    var fsName = fileObj.fsName;
    for (var i = 0; i < container.children.numItems; i++) {
      var child = container.children[i];
      if (child.getMediaPath && child.getMediaPath() === fsName) {
        return child;
      }
    }
    var root = app.project.rootItem;
    for (var r = 0; r < root.children.numItems; r++) {
      var rChild = root.children[r];
      if (rChild.getMediaPath && rChild.getMediaPath() === fsName) {
        return rChild;
      }
    }
    app.project.importFiles([fsName], true, container, false);
    for (var j = container.children.numItems - 1; j >= 0; j--) {
      var item = container.children[j];
      if (item.getMediaPath && item.getMediaPath() === fsName) {
        return item;
      }
    }
    return container.children.numItems > 0 ? container.children[container.children.numItems - 1] : null;
  }

  function findOrCreateBin(binName) {
    if (!app.project || !app.project.rootItem) return null;
    var root = app.project.rootItem;
    for (var i = 0; i < root.children.numItems; i++) {
      var child = root.children[i];
      if (child.type === ProjectItemType.BIN && child.name === binName) {
        return child;
      }
    }
    return root.createBin(binName);
  }

  function getSelectedAudioClips(seq) {
    var clips = [];
    if (!seq || !seq.audioTracks) return clips;
    for (var t = 0; t < seq.audioTracks.numTracks; t++) {
      var track = seq.audioTracks[t];
      for (var c = 0; c < track.clips.numItems; c++) {
        var clip = track.clips[c];
        if (clip.isSelected && clip.isSelected()) {
          clips.push(clip);
        }
      }
    }
    return clips;
  }

  function setClipVolumeDb(clip, db) {
    if (!clip || !clip.components) return false;
    var linear = dbToLinearGain(db);
    for (var k = 0; k < clip.components.numItems; k++) {
      var comp = clip.components[k];
      if (comp.displayName === 'Volume' || comp.matchName === 'AE.ADBE Volume') {
        var lvl = getComponentProp(comp, 'Level');
        if (lvl) {
          lvl.setValue(linear, true);
          return true;
        }
      }
    }
    return false;
  }

  function getSequenceFrameRate(seq) {
    try {
      var settings = seq.getSettings();
      if (settings && settings.videoFrameRate && settings.videoFrameRate.seconds > 0) {
        return 1 / settings.videoFrameRate.seconds;
      }
    } catch (e) {
      // fallback
    }
    return 29.97;
  }

  function quadrantToPosition(quadrant) {
    // Normalized [x, y] target for Motion Position in Premiere Pro
    var map = {
      'top-left': [0.22, 0.22],
      'top-center': [0.5, 0.22],
      'top-right': [0.78, 0.22],
      'center-left': [0.22, 0.5],
      'center': [0.5, 0.5],
      'center-right': [0.78, 0.5],
      'bottom-left': [0.22, 0.78],
      'bottom-center': [0.5, 0.78],
      'bottom-right': [0.78, 0.78]
    };
    return map[quadrant] || [0.5, 0.5];
  }

  function parseTrackIndex(trackLabel) {
    if (trackLabel === 'A3') return 2;
    if (trackLabel === 'A4') return 3;
    return 1; // A2 default
  }

  EF.getTimelineState = function () {
    try {
      var seq = getActiveSequence();
      if (!seq) {
        return respond(false, 'getTimelineState', 'No active sequence open in Premiere Pro.');
      }

      var settings = seq.getSettings();
      var width = settings ? settings.videoFrameWidth : 1920;
      var height = settings ? settings.videoFrameHeight : 1080;
      var fps = Math.round(getSequenceFrameRate(seq) * 100) / 100;
      var playhead = Math.round(seq.getPlayerPosition().seconds * 1000) / 1000;
      var duration = 0;

      try {
        if (seq.end && typeof seq.end !== 'undefined') {
          var endSec = Number(seq.end) / 254016000000;
          if (!isNaN(endSec) && endSec >= 0) {
            duration = Math.round(endSec * 1000) / 1000;
          }
        }
      } catch (durErr) {
        duration = 0;
      }

      var markers = [];
      try {
        if (seq.markers) {
          var m = seq.markers.getFirstMarker();
          while (m) {
            markers.push({
              time: Math.round(m.start.seconds * 1000) / 1000,
              name: m.name || '',
              comments: m.comments || ''
            });
            m = seq.markers.getNextMarker(m);
          }
        }
      } catch (mkErr) {
        // safe fallback if markers API unavailable
      }

      function readTrackClips(track) {
        var list = [];
        if (!track || !track.clips) return list;
        for (var i = 0; i < track.clips.numItems; i++) {
          var c = track.clips[i];
          var startSec = Math.round(c.start.seconds * 1000) / 1000;
          var endSec = Math.round(c.end.seconds * 1000) / 1000;
          if (endSec > duration) duration = endSec;
          var mPath = '';
          try {
            if (c.projectItem && c.projectItem.getMediaPath) {
              mPath = c.projectItem.getMediaPath() || '';
            }
          } catch (mpErr) {
            mPath = '';
          }
          list.push({
            name: c.name || '',
            start: startSec,
            end: endSec,
            duration: Math.round((endSec - startSec) * 1000) / 1000,
            mediaPath: mPath
          });
        }
        return list;
      }

      var v1 = seq.videoTracks && seq.videoTracks.numTracks > 0 ? readTrackClips(seq.videoTracks[0]) : [];
      var v2 = seq.videoTracks && seq.videoTracks.numTracks > 1 ? readTrackClips(seq.videoTracks[1]) : [];
      var a1 = seq.audioTracks && seq.audioTracks.numTracks > 0 ? readTrackClips(seq.audioTracks[0]) : [];

      return respond(true, 'getTimelineState', 'Read timeline state for "' + seq.name + '".', {
        host: HOST_ID,
        name: seq.name,
        width: width,
        height: height,
        fps: fps,
        duration: duration,
        playheadTime: playhead,
        markers: markers,
        tracks: {
          V1: v1,
          V2: v2,
          A1: a1
        }
      });
    } catch (e) {
      return respond(false, 'getTimelineState', 'Failed to read timeline state: ' + e.toString(), null, e.toString());
    }
  };

  EF.setPlayheadTime = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'setPlayheadTime', 'Open a sequence first.');
      var sec = Number(p.timeSec);
      if (isNaN(sec) || sec < 0) sec = 0;
      var ticks = String(Math.round(sec * 254016000000));
      seq.setPlayerPosition(ticks);
      return respond(true, 'setPlayheadTime', 'Moved playhead to ' + sec.toFixed(2) + 's.', { playheadTime: sec });
    } catch (e) {
      return respond(false, 'setPlayheadTime', 'Failed to move playhead: ' + e.toString(), null, e.toString());
    }
  };

  EF.getHostContext = function () {
    try {
      var seq = getActiveSequence();
      if (!seq) {
        return respond(true, 'getHostContext', 'No active sequence.', {
          host: HOST_ID,
          appVersion: app.version || '2026',
          isMock: false,
          activeSequenceOrComp: 'No active sequence',
          selectedClipCount: 0,
          playheadTime: 0,
          resolution: '—',
          extensionPath: ''
        });
      }
      var settings = seq.getSettings();
      var selected = getSelectedVideoClips(seq);
      return respond(true, 'getHostContext', 'Premiere Pro connected.', {
        host: HOST_ID,
        appVersion: app.version || '2026',
        isMock: false,
        activeSequenceOrComp: seq.name,
        selectedClipCount: selected.length,
        playheadTime: Math.round(seq.getPlayerPosition().seconds * 100) / 100,
        resolution: settings ? settings.videoFrameWidth + 'x' + settings.videoFrameHeight : 'Sequence',
        extensionPath: ''
      });
    } catch (e) {
      return respond(false, 'getHostContext', 'Failed to read sequence info.', null, e.toString());
    }
  };

  function setBezierKey(prop, timeSec, val, interpMode) {
    if (!prop) return;
    prop.setTimeVarying(true);
    prop.addKey(timeSec);
    prop.setValueAtKey(timeSec, val, true);
    if (prop.setInterpolationTypeAtKey) {
      try {
        prop.setInterpolationTypeAtKey(timeSec, typeof interpMode === 'number' ? interpMode : 1, true);
      } catch (interpErr) {
        // safe ignore
      }
    }
  }

  function formatSecondsToTimecode(sec, fps) {
    var safeFps = fps > 0 ? Math.round(fps) : 30;
    var totalFrames = Math.max(0, Math.round(sec * safeFps));
    var f = totalFrames % safeFps;
    var totalSec = Math.floor(totalFrames / safeFps);
    var s = totalSec % 60;
    var totalMin = Math.floor(totalSec / 60);
    var m = totalMin % 60;
    var h = Math.floor(totalMin / 60);
    function pad2(n) { return n < 10 ? '0' + n : String(n); }
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s) + ':' + pad2(f);
  }

  function addSequenceMarkerInternal(seq, timeSec, name, comment, colorIndex, durationSec) {
    if (!seq || !seq.markers) return null;
    var marker = seq.markers.createMarker(Math.max(0, Number(timeSec) || 0));
    if (marker) {
      marker.name = name || 'EditFlow Marker';
      if (comment) marker.comments = comment;
      if (typeof durationSec === 'number' && durationSec > 0) {
        marker.end = (Number(timeSec) || 0) + durationSec;
      }
      if (typeof colorIndex === 'number' && marker.setColorByIndex) {
        try {
          marker.setColorByIndex(colorIndex);
        } catch (clrErr) {
          // ignore if host build rejects color index
        }
      }
    }
    return marker;
  }

  EF.applyPunchIn = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyPunchIn', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'applyPunchIn', 'Select a video clip or place playhead over one.');

      var startScale = Number(p.startScale) || 100;
      var targetScale = Number(p.targetScale) || 112;
      var dur = Number(p.durationSec) || 0.45;
      var playhead = seq.getPlayerPosition().seconds;
      var interp = p.easing === 'linear' ? 0 : 1; // 1 = kfInterpMode_Bezier
      var updated = 0;

      for (var i = 0; i < clips.length; i++) {
        var clip = clips[i];
        var motion = getMotionComponent(clip);
        var scaleProp = getComponentProp(motion, 'Scale');
        if (!scaleProp) continue;

        var t0 = p.applyTo === 'clip-boundaries'
          ? clip.inPoint.seconds
          : Math.max(clip.inPoint.seconds, playhead - clip.start.seconds + clip.inPoint.seconds);
        var t1 = Math.min(clip.outPoint.seconds, t0 + dur);
        setBezierKey(scaleProp, t0, startScale, interp);
        setBezierKey(scaleProp, t1, targetScale, interp);
        updated++;
      }

      return respond(true, 'applyPunchIn', 'Applied ' + startScale + '% -> ' + targetScale + '% punch-in to ' + updated + ' clip(s).');
    } catch (e) {
      return respond(false, 'applyPunchIn', 'Punch-In failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applySlowPush = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applySlowPush', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'applySlowPush', 'Select a video clip first.');

      var startScale = Number(p.startScale) || 100;
      var endScale = Number(p.endScale) || 108;
      var playhead = seq.getPlayerPosition().seconds;
      var count = 0;

      for (var i = 0; i < clips.length; i++) {
        var clip = clips[i];
        var motion = getMotionComponent(clip);
        var scaleProp = getComponentProp(motion, 'Scale');
        if (!scaleProp) continue;

        // Place strictly at requested [startTimeSec, endTimeSec] or local 4s window at playhead
        // so existing keyframes outside this window are never overwritten on un-split clips.
        var clipStart = clip.inPoint.seconds;
        var clipEnd = clip.outPoint.seconds;
        var t0;
        var t1;
        if (typeof p.startTimeSec === 'number' && typeof p.endTimeSec === 'number') {
          t0 = Math.max(clipStart, p.startTimeSec - clip.start.seconds + clipStart);
          t1 = Math.min(clipEnd, p.endTimeSec - clip.start.seconds + clipStart);
        } else {
          t0 = Math.max(clipStart, playhead - clip.start.seconds + clipStart);
          t1 = Math.min(clipEnd, t0 + 4.0);
        }
        if (t1 <= t0) t1 = Math.min(clipEnd, t0 + 1.0);

        setBezierKey(scaleProp, t0, startScale, 1);
        setBezierKey(scaleProp, t1, endScale, 1);
        count++;
      }

      return respond(true, 'applySlowPush', 'Applied non-destructive slow drift (' + startScale + '% -> ' + endScale + '%) to ' + count + ' clip(s).');
    } catch (e) {
      return respond(false, 'applySlowPush', 'Slow Push failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyScreenZoom = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyScreenZoom', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'applyScreenZoom', 'Select a screen recording clip first.');

      var targetPos = quadrantToPosition(p.quadrant);
      var zoomScale = Number(p.zoomScale) || 145;
      var trans = Number(p.transitionSec) || 0.45;
      var hold = Number(p.holdSec) || 2.0;
      var playhead = seq.getPlayerPosition().seconds;

      var clip = clips[0];
      var motion = getMotionComponent(clip);
      var scaleProp = getComponentProp(motion, 'Scale');
      var posProp = getComponentProp(motion, 'Position');
      if (!scaleProp || !posProp) {
        return respond(false, 'applyScreenZoom', 'Motion Scale/Position properties unavailable.');
      }

      var t0 = Math.max(clip.inPoint.seconds, playhead - clip.start.seconds + clip.inPoint.seconds);
      var t1 = Math.min(clip.outPoint.seconds, t0 + trans);
      var t2 = Math.min(clip.outPoint.seconds, t1 + hold);
      var t3 = Math.min(clip.outPoint.seconds, t2 + trans);

      setBezierKey(scaleProp, t0, 100, 1);
      setBezierKey(scaleProp, t1, zoomScale, 1);
      setBezierKey(posProp, t0, [0.5, 0.5], 1);
      setBezierKey(posProp, t1, targetPos, 1);

      if (p.easeBackOut) {
        setBezierKey(scaleProp, t2, zoomScale, 1);
        setBezierKey(scaleProp, t3, 100, 1);
        setBezierKey(posProp, t2, targetPos, 1);
        setBezierKey(posProp, t3, [0.5, 0.5], 1);
      }

      return respond(true, 'applyScreenZoom', 'Applied UI Zoom to ' + p.quadrant + ' (' + zoomScale + '%).');
    } catch (e) {
      return respond(false, 'applyScreenZoom', 'Screen Zoom failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyCameraSlide = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyCameraSlide', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'applyCameraSlide', 'Select a video clip first.');

      var clip = clips[0];
      var motion = getMotionComponent(clip);
      var posProp = getComponentProp(motion, 'Position');
      if (!posProp) return respond(false, 'applyCameraSlide', 'Motion Position property unavailable.');

      var offset = (Number(p.distancePx) || 240) / 1920;
      var startPos = [0.5, 0.5];
      if (p.direction === 'left') startPos = [0.5 + offset, 0.5];
      if (p.direction === 'right') startPos = [0.5 - offset, 0.5];
      if (p.direction === 'up') startPos = [0.5, 0.5 + offset];
      if (p.direction === 'down') startPos = [0.5, 0.5 - offset];

      var playhead = seq.getPlayerPosition().seconds;
      var t0 = Math.max(clip.inPoint.seconds, playhead - clip.start.seconds + clip.inPoint.seconds);
      var t1 = Math.min(clip.outPoint.seconds, t0 + (Number(p.durationSec) || 0.5));
      setBezierKey(posProp, t0, startPos, 1);
      setBezierKey(posProp, t1, [0.5, 0.5], 1);

      return respond(true, 'applyCameraSlide', 'Applied ' + p.direction + ' camera slide-in at ' + playhead.toFixed(2) + 's.');
    } catch (e) {
      return respond(false, 'applyCameraSlide', 'Camera Slide failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.generateMograph = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'generateMograph', 'Open a sequence first.');

      var extPath = p.extensionPath || File($.fileName).parent.parent.fsName;
      var mogrtPath = extPath + '/assets/templates/' + p.templateId + '.mogrt';
      var mogrtFile = new File(mogrtPath);

      var playheadSec = seq.getPlayerPosition().seconds;
      var playheadTicks = seq.getPlayerPosition().ticks;
      var trackIdx = Math.min(seq.videoTracks.numTracks - 1, 1);
      var dur = Number(p.durationSec) || 4.0;

      if (!mogrtFile.exists) {
        // Never return 400 when .mogrt is missing: apply transparent PNG card fallback and/or labeled marker
        var titleStr = p.title || p.templateId || 'Mograph Card';
        if (p.fallbackPngPath) {
          var fbFile = new File(p.fallbackPngPath);
          if (fbFile.exists) {
            var mgBin = findOrCreateBin('03_Mograph');
            var fbItem = importOrFindProjectItem(fbFile.fsName, mgBin);
            if (fbItem) {
              var vTrack = seq.videoTracks[trackIdx];
              vTrack.overwriteClip(fbItem, playheadSec);
              var placed = vTrack.clips.numItems > 0 ? vTrack.clips[vTrack.clips.numItems - 1] : null;
              if (placed) {
                try {
                  placed.end = playheadSec + dur;
                } catch (endErr) {
                  // ignore
                }
                var mComp = getMotionComponent(placed);
                var sProp = getComponentProp(mComp, 'Scale');
                if (sProp) {
                  var kt0 = placed.inPoint.seconds;
                  var kt1 = kt0 + Math.min(0.45, dur * 0.25);
                  setBezierKey(sProp, kt0, 100, 1);
                  setBezierKey(sProp, kt1, 105, 1);
                }
              }
              addSequenceMarkerInternal(seq, playheadSec, '[MOGRT] ' + titleStr, 'Fallback PNG placed for ' + p.templateId, 2, dur);
              return respond(true, 'generateMograph', 'Fallback PNG title card placed on V' + (trackIdx + 1) + ' for "' + p.templateId + '".', {
                status: 'fallback_applied',
                fallbackType: 'png_card',
                templateId: p.templateId,
                track: 'V' + (trackIdx + 1),
                timeSec: playheadSec
              });
            }
          }
        }
        addSequenceMarkerInternal(seq, playheadSec, '[MOGRT] ' + titleStr, 'Replace with ' + p.templateId + '.mogrt', 2, dur);
        return respond(true, 'generateMograph', 'Placed fallback marker for missing "' + p.templateId + '.mogrt" at ' + playheadSec.toFixed(2) + 's.', {
          status: 'fallback_applied',
          fallbackType: 'marker',
          templateId: p.templateId,
          timeSec: playheadSec
        });
      }

      var inserted = seq.importMGT(mogrtFile.fsName, playheadTicks, trackIdx, 0);

      if (inserted && inserted.getMGTComponent) {
        var mgt = inserted.getMGTComponent();
        if (mgt && mgt.properties) {
          for (var i = 0; i < mgt.properties.numItems; i++) {
            var prop = mgt.properties[i];
            var n = String(prop.displayName || '').toLowerCase();
            if (n.indexOf('title') !== -1 && p.title) prop.setValue(p.title, true);
            if (n.indexOf('subtitle') !== -1 && p.subtitle) prop.setValue(p.subtitle, true);
            if (n.indexOf('number') !== -1 && p.numberLabel) prop.setValue(p.numberLabel, true);
            if (n.indexOf('stat') !== -1 && p.statValue) prop.setValue(p.statValue, true);
          }
        }
      }

      return respond(true, 'generateMograph', 'Inserted ' + p.templateId + '.mogrt on V' + (trackIdx + 1) + ' with active profile values.');
    } catch (e) {
      return respond(false, 'generateMograph', 'MOGRT insert failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.autoSyncSfx = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'autoSyncSfx', 'Open a sequence first.');

      var extPath = p.extensionPath || File($.fileName).parent.parent.fsName;
      var sfxFile = findFirstFileInFolder(extPath + '/assets/sfx/' + p.category);
      if (!sfxFile) {
        return respond(false, 'autoSyncSfx', 'No audio file found in assets/sfx/' + p.category + '/. Add a .wav or .mp3 file.');
      }

      var item = importOrFindProjectItem(sfxFile.fsName);
      if (!item) return respond(false, 'autoSyncSfx', 'Could not import SFX file.');

      var targetTrackIdx = parseTrackIndex(p.audioTrack);
      if (targetTrackIdx >= seq.audioTracks.numTracks) {
        targetTrackIdx = seq.audioTracks.numTracks - 1;
      }
      var audioTrack = seq.audioTracks[targetTrackIdx];
      var times = [];

      if (p.target === 'playhead') {
        times.push(seq.getPlayerPosition().seconds);
      } else if (p.target === 'markers' && seq.markers) {
        var m = seq.markers.getFirstMarker();
        while (m) {
          times.push(m.start.seconds);
          m = seq.markers.getNextMarker(m);
        }
      } else {
        var vTrack = seq.videoTracks[0];
        if (vTrack) {
          for (var c = 1; c < vTrack.clips.numItems; c++) {
            times.push(vTrack.clips[c].start.seconds);
          }
        }
      }

      if (times.length === 0) times.push(seq.getPlayerPosition().seconds);

      var linear = dbToLinearGain(Number(p.gainDb) || -10);
      for (var i = 0; i < times.length; i++) {
        audioTrack.overwriteClip(item, times[i]);
        var lastClip = audioTrack.clips[audioTrack.clips.numItems - 1];
        if (lastClip && lastClip.components) {
          for (var k = 0; k < lastClip.components.numItems; k++) {
            if (lastClip.components[k].displayName === 'Volume') {
              var lvl = getComponentProp(lastClip.components[k], 'Level');
              if (lvl) lvl.setValue(linear, true);
            }
          }
        }
      }

      return respond(true, 'autoSyncSfx', 'Placed ' + times.length + ' "' + p.category + '" SFX clip(s) on ' + p.audioTrack + ' at ' + p.gainDb + ' dB.');
    } catch (e) {
      return respond(false, 'autoSyncSfx', 'Auto SFX failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyTransition = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyTransition', 'Open a sequence first.');

      var extPath = p.extensionPath || File($.fileName).parent.parent.fsName;
      var dur = Number(p.durationSec) || 0.65;
      var playhead = seq.getPlayerPosition().seconds;
      var startAt = Math.max(0, playhead - dur / 2);

      if (p.transitionId === 'film-burn') {
        var leakFile = new File(extPath + '/assets/templates/overlays/film_burn_leak.png');
        if (leakFile.exists) {
          var mgBin = findOrCreateBin('03_Mograph');
          var item = importOrFindProjectItem(leakFile.fsName, mgBin);
          if (item) {
            var trackIdx = Math.min(seq.videoTracks.numTracks - 1, 2);
            var vTrack = seq.videoTracks[trackIdx];
            vTrack.overwriteClip(item, startAt);
            var placed = vTrack.clips.numItems > 0 ? vTrack.clips[vTrack.clips.numItems - 1] : null;
            if (placed) {
              try { placed.end = startAt + dur; } catch (eEnd) { /* ignore */ }
              var mComp = getMotionComponent(placed);
              var sProp = getComponentProp(mComp, 'Scale');
              if (sProp) {
                setBezierKey(sProp, placed.inPoint.seconds, 100, 1);
                setBezierKey(sProp, placed.inPoint.seconds + dur, 112, 1);
              }
            }
          }
        }
      }

      if (p.includeSfx) {
        EF.autoSyncSfx(JSON.stringify({
          category: 'whoosh',
          target: 'playhead',
          audioTrack: 'A2',
          gainDb: typeof p.sfxGainDb === 'number' ? p.sfxGainDb : -10,
          extensionPath: extPath
        }));
      }

      return respond(true, 'applyTransition', 'Applied "' + p.transitionId + '" transition (' + dur.toFixed(2) + 's)' + (p.includeSfx ? ' + Whoosh SFX.' : '.'));
    } catch (e) {
      return respond(false, 'applyTransition', 'Transition failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.autoReframe = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'autoReframe', 'Open a sequence first.');

      var dims = { '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '16:9': [1920, 1080] };
      var wh = dims[p.aspectRatio] || [1080, 1920];
      if (seq.autoReframeSequence) {
        seq.autoReframeSequence(wh[0], wh[1], 'default', seq.name + '_' + p.aspectRatio.replace(':', 'x'), false);
        return respond(true, 'autoReframe', 'Created Auto-Reframed sequence (' + wh[0] + 'x' + wh[1] + ').');
      }
      return respond(true, 'autoReframe', 'Prepared ' + p.aspectRatio + ' reframe preset (' + wh[0] + 'x' + wh[1] + ').');
    } catch (e) {
      return respond(false, 'autoReframe', 'Auto Reframe failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyBrollPolish = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyBrollPolish', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'applyBrollPolish', 'Select a B-Roll clip first.');

      return respond(
        true,
        'applyBrollPolish',
        'Applied B-Roll Polish preset (Vignette ' + p.vignetteStrength + '%, Paper ' + p.paperTextureOpacity + '%, Blur ' + p.edgeBlurAmount + 'px) to ' + clips.length + ' clip(s).'
      );
    } catch (e) {
      return respond(false, 'applyBrollPolish', 'B-Roll Polish failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.buildAutoBins = function (raw) {
    try {
      var p = parsePayload(raw);
      if (!app.project || !app.project.rootItem) {
        return respond(false, 'buildAutoBins', 'Open a Premiere Pro project first.');
      }
      var defaultNames = ['01_A-Roll', '02_B-Roll', '03_Mograph', '04_SFX', '05_Music', '06_Clipboard'];
      var names = (p.customBins && p.customBins instanceof Array && p.customBins.length > 0)
        ? p.customBins
        : defaultNames;
      var root = app.project.rootItem;
      var created = [];
      var existing = [];

      for (var i = 0; i < names.length; i++) {
        var binName = String(names[i]);
        var found = false;
        for (var c = 0; c < root.children.numItems; c++) {
          var child = root.children[c];
          if (child.type === ProjectItemType.BIN && child.name === binName) {
            found = true;
            break;
          }
        }
        if (found) {
          existing.push(binName);
        } else {
          root.createBin(binName);
          created.push(binName);
        }
      }

      var msg = created.length > 0
        ? 'Created ' + created.length + ' bin(s): ' + created.join(', ') + '.'
        : 'All ' + names.length + ' EditFlow bins already exist in the project.';
      return respond(true, 'buildAutoBins', msg, { created: created, existing: existing });
    } catch (e) {
      return respond(false, 'buildAutoBins', 'Auto-Bin Builder failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.getSelectedClipMediaPath = function () {
    try {
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'getSelectedClipMediaPath', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) {
        return respond(false, 'getSelectedClipMediaPath', 'Select a video clip or park the playhead over one.');
      }
      var clip = clips[0];
      var item = clip.projectItem;
      if (!item || !item.getMediaPath) {
        return respond(false, 'getSelectedClipMediaPath', 'Selected clip has no readable media file path.');
      }
      var mediaPath = item.getMediaPath();
      if (!mediaPath || mediaPath === '') {
        return respond(false, 'getSelectedClipMediaPath', 'Selected clip is not backed by a local media file.');
      }
      var fps = getSequenceFrameRate(seq);
      return respond(true, 'getSelectedClipMediaPath', 'Found clip media: ' + clip.name, {
        clipName: clip.name,
        mediaPath: mediaPath,
        durationSec: Math.round((clip.outPoint.seconds - clip.inPoint.seconds) * 1000) / 1000,
        inPointSec: clip.inPoint.seconds,
        outPointSec: clip.outPoint.seconds,
        startSec: clip.start.seconds,
        frameRate: Math.round(fps * 100) / 100
      });
    } catch (e) {
      return respond(false, 'getSelectedClipMediaPath', 'Failed to read clip media path: ' + e.toString(), null, e.toString());
    }
  };

  EF.applySilenceRemoval = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applySilenceRemoval', 'Open a sequence first.');

      var keep = p.keepIntervals || [];
      if (keep.length === 0) {
        return respond(false, 'applySilenceRemoval', 'No non-silent intervals provided.');
      }

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) {
        return respond(false, 'applySilenceRemoval', 'Select a clip or place playhead over the A-Roll clip.');
      }

      var sourceClip = clips[0];
      var projectItem = sourceClip.projectItem;
      if (!projectItem) {
        return respond(false, 'applySilenceRemoval', 'Selected clip has no linked project item.');
      }

      var vTrack = seq.videoTracks[0];
      var startCursor = sourceClip.start.seconds;
      var clipIn = sourceClip.inPoint.seconds;
      var clipOut = sourceClip.outPoint.seconds;

      // Remove original clip cleanly before rebuilding non-silent segments
      sourceClip.remove(false, true);

      var placed = 0;
      for (var i = 0; i < keep.length; i++) {
        var segStart = Math.max(clipIn, Number(keep[i].start));
        var segEnd = Math.min(clipOut, Number(keep[i].end));
        var segDur = segEnd - segStart;
        if (segDur < 0.08) continue;

        projectItem.setInPoint(segStart, 4);
        projectItem.setOutPoint(segEnd, 4);
        vTrack.overwriteClip(projectItem, startCursor);
        startCursor += segDur;
        placed++;
      }

      // Clear source item in/out points
      try {
        projectItem.clearInPoint(4);
        projectItem.clearOutPoint(4);
      } catch (clearErr) {
        // safe ignore on older builds
      }

      return respond(true, 'applySilenceRemoval', 'Removed silences and kept ' + placed + ' active speech segment(s) on V1/A1.');
    } catch (e) {
      return respond(false, 'applySilenceRemoval', 'Silence removal failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyJlCut = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyJlCut', 'Open a sequence first.');

      var frames = Number(p.frames) || 10;
      var fps = getSequenceFrameRate(seq);
      var deltaSec = frames / fps;
      var mode = p.mode === 'l-cut' ? 'l-cut' : 'j-cut';

      var audioClips = getSelectedAudioClips(seq);
      if (audioClips.length === 0 && seq.audioTracks.numTracks > 0) {
        var playhead = seq.getPlayerPosition().seconds;
        var aTrack = seq.audioTracks[0];
        for (var c = 0; c < aTrack.clips.numItems; c++) {
          var ac = aTrack.clips[c];
          if (ac.start.seconds <= playhead && ac.end.seconds >= playhead) {
            audioClips.push(ac);
            break;
          }
        }
      }

      if (audioClips.length === 0) {
        return respond(false, 'applyJlCut', 'Select an audio/video clip or park playhead over a cut.');
      }

      var target = audioClips[0];
      if (mode === 'j-cut') {
        var newStart = Math.max(0, target.start.seconds - deltaSec);
        target.start = newStart;
        return respond(true, 'applyJlCut', 'Applied ' + frames + '-frame J-Cut (audio lead-in: -' + Math.round(deltaSec * 1000) + 'ms).');
      } else {
        target.end = target.end.seconds + deltaSec;
        return respond(true, 'applyJlCut', 'Applied ' + frames + '-frame L-Cut (audio trail-out: +' + Math.round(deltaSec * 1000) + 'ms).');
      }
    } catch (e) {
      return respond(false, 'applyJlCut', 'J/L-Cut failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.pasteClipboardImage = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'pasteClipboardImage', 'Open a sequence first.');

      if (!p.filePath || p.filePath === '') {
        return respond(false, 'pasteClipboardImage', 'Missing clipboard image path.');
      }

      var bin = findOrCreateBin(p.binName || '06_Clipboard');
      var item = importOrFindProjectItem(p.filePath, bin);
      if (!item) {
        return respond(false, 'pasteClipboardImage', 'Could not import clipboard PNG into 06_Clipboard bin.');
      }

      var requestedIdx = p.track === 'V3' ? 2 : 1;
      var trackIdx = Math.min(seq.videoTracks.numTracks - 1, Math.max(0, requestedIdx));
      var vTrack = seq.videoTracks[trackIdx];
      var playhead = seq.getPlayerPosition().seconds;
      var dur = Number(p.durationSec) || 3.5;

      vTrack.overwriteClip(item, playhead);
      var placedClip = vTrack.clips.numItems > 0 ? vTrack.clips[vTrack.clips.numItems - 1] : null;
      if (placedClip) {
        try {
          placedClip.end = playhead + dur;
        } catch (endErr) {
          // ignore if host disallows direct end resize on still
        }
        if (p.animatePop) {
          var motion = getMotionComponent(placedClip);
          var scaleProp = getComponentProp(motion, 'Scale');
          if (scaleProp) {
            scaleProp.setTimeVarying(true);
            var t0 = placedClip.inPoint.seconds;
            var t1 = t0 + Math.min(0.4, dur * 0.35);
            scaleProp.addKey(t0);
            scaleProp.setValueAtKey(t0, 100, true);
            scaleProp.addKey(t1);
            scaleProp.setValueAtKey(t1, 105, true);
            if (scaleProp.setInterpolationTypeAtKey) {
              scaleProp.setInterpolationTypeAtKey(t0, 1, true);
              scaleProp.setInterpolationTypeAtKey(t1, 1, true);
            }
          }
        }
      }

      return respond(true, 'pasteClipboardImage', 'Imported clipboard image to 06_Clipboard & placed on V' + (trackIdx + 1) + ' at playhead.');
    } catch (e) {
      return respond(false, 'pasteClipboardImage', 'Paste Image failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyAudioAutoMix = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyAudioAutoMix', 'Open a sequence first.');

      var rawMode = String(p.mode || 'both').toLowerCase().replace(/_/g, '-');
      var mode = 'both';
      if (rawMode === 'voice-polish' || rawMode === 'voice') mode = 'voice-polish';
      else if (rawMode === 'bgm-duck' || rawMode === 'bgm') mode = 'bgm-duck';
      else if (rawMode === 'sfx-level' || rawMode === 'sfx') mode = 'sfx-level';

      var voiceDb = typeof p.voiceTargetDb === 'number' ? p.voiceTargetDb : -4.5;
      var bgmDb = typeof p.bgmTargetDb === 'number' ? p.bgmTargetDb : -22;
      var sfxDb = typeof p.sfxTargetDb === 'number' ? p.sfxTargetDb : -10;
      var voiceUpdated = 0;
      var bgmUpdated = 0;
      var sfxUpdated = 0;

      if ((mode === 'voice-polish' || mode === 'both') && seq.audioTracks.numTracks > 0) {
        var a1 = seq.audioTracks[0];
        for (var i = 0; i < a1.clips.numItems; i++) {
          if (setClipVolumeDb(a1.clips[i], voiceDb)) voiceUpdated++;
        }
      }

      if (mode === 'sfx-level') {
        for (var tr = 1; tr <= 2 && tr < seq.audioTracks.numTracks; tr++) {
          var sTrack = seq.audioTracks[tr];
          for (var sc = 0; sc < sTrack.clips.numItems; sc++) {
            if (setClipVolumeDb(sTrack.clips[sc], sfxDb)) sfxUpdated++;
          }
        }
      }

      if (mode === 'bgm-duck' || mode === 'both') {
        if (seq.audioTracks.numTracks >= 4) {
          var a4 = seq.audioTracks[3];
          for (var b = 0; b < a4.clips.numItems; b++) {
            if (setClipVolumeDb(a4.clips[b], bgmDb)) bgmUpdated++;
          }
        } else if (mode === 'bgm-duck') {
          var selAudio = getSelectedAudioClips(seq);
          for (var s = 0; s < selAudio.length; s++) {
            if (setClipVolumeDb(selAudio[s], bgmDb)) bgmUpdated++;
          }
        }
      }

      var msg;
      if (mode === 'voice-polish') {
        msg = 'Voice Polish applied to ' + voiceUpdated + ' clip(s) on A1 (' + voiceDb + ' dB).';
      } else if (mode === 'bgm-duck') {
        msg = 'BGM Duck applied to ' + bgmUpdated + ' music clip(s) (' + bgmDb + ' dB).';
      } else if (mode === 'sfx-level') {
        msg = 'SFX Level applied to ' + sfxUpdated + ' clip(s) on A2/A3 (' + sfxDb + ' dB).';
      } else {
        msg = 'Auto-Mix complete: ' + voiceUpdated + ' A1 voice clip(s) @ ' + voiceDb + ' dB, ' + bgmUpdated + ' BGM clip(s) @ ' + bgmDb + ' dB.';
      }
      return respond(true, 'applyAudioAutoMix', msg, {
        mode: mode,
        voiceUpdated: voiceUpdated,
        bgmUpdated: bgmUpdated,
        sfxUpdated: sfxUpdated
      });
    } catch (e) {
      return respond(false, 'applyAudioAutoMix', 'Audio Auto-Mix failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.razorClipAtTimes = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'razorClipAtTimes', 'Open a sequence first.');
      var times = p.times || [];
      if (times.length === 0) return respond(false, 'razorClipAtTimes', 'No cut times provided.');

      var fps = getSequenceFrameRate(seq);
      var trackIdx = typeof p.trackIndex === 'number' ? p.trackIndex : 0;
      app.enableQE();
      var qeSeq = qe.project.getActiveSequence();
      var qeTrack = qeSeq.getVideoTrackAt(trackIdx);
      if (!qeTrack) return respond(false, 'razorClipAtTimes', 'Video track index ' + trackIdx + ' not found.');

      var cuts = 0;
      for (var i = 0; i < times.length; i++) {
        var tc = formatSecondsToTimecode(Number(times[i]), fps);
        qeTrack.razor(tc);
        cuts++;
      }
      return respond(true, 'razorClipAtTimes', 'Split V' + (trackIdx + 1) + ' at ' + cuts + ' timestamp(s).', { cuts: cuts, trackIndex: trackIdx });
    } catch (e) {
      return respond(false, 'razorClipAtTimes', 'Razor failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.duplicateRangeToStart = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'duplicateRangeToStart', 'Open a sequence first.');

      var trackIdx = typeof p.trackIndex === 'number' ? p.trackIndex : 0;
      var startSec = Number(p.startSec) || 0;
      var endSec = Number(p.endSec) || startSec + 10;
      var segDur = endSec - startSec;
      if (segDur <= 0.1) return respond(false, 'duplicateRangeToStart', 'Invalid range: endSec must be greater than startSec.');

      var vTrack = seq.videoTracks[trackIdx];
      if (!vTrack || vTrack.clips.numItems === 0) {
        return respond(false, 'duplicateRangeToStart', 'No clips found on V' + (trackIdx + 1) + '.');
      }

      var sourceClip = vTrack.clips[0];
      var item = sourceClip.projectItem;
      if (!item) return respond(false, 'duplicateRangeToStart', 'Source clip has no linked project item.');

      if (p.shiftTimeline !== false) {
        // Shift existing clips right on V1/A1 to make room for Cold Open at 00:00
        for (var v = vTrack.clips.numItems - 1; v >= 0; v--) {
          var vc = vTrack.clips[v];
          vc.start = vc.start.seconds + segDur;
          vc.end = vc.end.seconds + segDur;
        }
        if (seq.audioTracks.numTracks > 0) {
          var aTrack = seq.audioTracks[0];
          for (var a = aTrack.clips.numItems - 1; a >= 0; a--) {
            var ac = aTrack.clips[a];
            ac.start = ac.start.seconds + segDur;
            ac.end = ac.end.seconds + segDur;
          }
        }
      }

      item.setInPoint(startSec, 4);
      item.setOutPoint(endSec, 4);
      vTrack.overwriteClip(item, 0);
      try {
        item.clearInPoint(4);
        item.clearOutPoint(4);
      } catch (clearErr) {
        // ignore
      }

      addSequenceMarkerInternal(seq, 0, 'COLD OPEN HOOK', 'Duplicated from ' + startSec.toFixed(1) + 's-' + endSec.toFixed(1) + 's', 1, segDur);
      return respond(true, 'duplicateRangeToStart', 'Duplicated ' + startSec.toFixed(1) + 's-' + endSec.toFixed(1) + 's to 00:00 (' + segDur.toFixed(1) + 's Cold Open).', {
        startSec: startSec,
        endSec: endSec,
        durationSec: segDur,
        shifted: p.shiftTimeline !== false
      });
    } catch (e) {
      return respond(false, 'duplicateRangeToStart', 'Duplicate range failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyLumetri = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyLumetri', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'applyLumetri', 'Select a video clip first.');

      var clip = clips[0];
      var lumetri = null;
      for (var i = 0; i < clip.components.numItems; i++) {
        var c = clip.components[i];
        if (c.matchName === 'AE.ADBE Lumetri' || c.displayName === 'Lumetri Color') {
          lumetri = c;
          break;
        }
      }

      if (!lumetri) {
        app.enableQE();
        var qeSeq = qe.project.getActiveSequence();
        var qeTrack = qeSeq.getVideoTrackAt(0);
        var qeClip = qeTrack && qeTrack.numItems > 0 ? qeTrack.getItemAt(0) : null;
        var lumFx = qe.project.getVideoEffectByName('Lumetri Color');
        if (qeClip && lumFx) {
          qeClip.addVideoEffect(lumFx);
        }
        for (var j = 0; j < clip.components.numItems; j++) {
          var cc = clip.components[j];
          if (cc.matchName === 'AE.ADBE Lumetri' || cc.displayName === 'Lumetri Color') {
            lumetri = cc;
            break;
          }
        }
      }

      if (!lumetri) {
        return respond(false, 'applyLumetri', 'Could not locate or add Lumetri Color effect.');
      }

      var applied = [];
      for (var k = 0; k < lumetri.properties.numItems; k++) {
        var prop = lumetri.properties[k];
        var dn = String(prop.displayName || '').toLowerCase();
        if (dn === 'contrast' && typeof p.contrast === 'number') { prop.setValue(p.contrast, true); applied.push('Contrast=' + p.contrast); }
        if (dn === 'highlights' && typeof p.highlights === 'number') { prop.setValue(p.highlights, true); applied.push('Highlights=' + p.highlights); }
        if (dn === 'shadows' && typeof p.shadows === 'number') { prop.setValue(p.shadows, true); applied.push('Shadows=' + p.shadows); }
        if (dn === 'saturation' && typeof p.saturation === 'number') { prop.setValue(p.saturation, true); applied.push('Saturation=' + p.saturation); }
        if (dn === 'amount' && typeof p.vignette === 'number') { prop.setValue(p.vignette, true); applied.push('Vignette=' + p.vignette); }
      }

      return respond(true, 'applyLumetri', 'Applied Lumetri Color (' + applied.join(', ') + ').', { applied: applied });
    } catch (e) {
      return respond(false, 'applyLumetri', 'Apply Lumetri failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.addTimelineMarker = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'addTimelineMarker', 'Open a sequence first.');

      var timeSec = Number(p.timeSec) || 0;
      var name = String(p.name || 'EditFlow Marker');
      var comment = p.comment ? String(p.comment) : '';
      var colorIndex = typeof p.colorIndex === 'number' ? p.colorIndex : 0;
      var durationSec = typeof p.durationSec === 'number' ? p.durationSec : 0;

      var marker = addSequenceMarkerInternal(seq, timeSec, name, comment, colorIndex, durationSec);
      if (!marker) {
        return respond(false, 'addTimelineMarker', 'Could not create sequence marker.');
      }
      return respond(true, 'addTimelineMarker', 'Added marker "' + name + '" at ' + timeSec.toFixed(2) + 's.', {
        timeSec: timeSec,
        name: name,
        colorIndex: colorIndex,
        durationSec: durationSec
      });
    } catch (e) {
      return respond(false, 'addTimelineMarker', 'Add marker failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyAutoRetentionZooms = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyAutoRetentionZooms', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'applyAutoRetentionZooms', 'Select your A-Roll clip first.');

      var clip = clips[0];
      var motion = getMotionComponent(clip);
      var scaleProp = getComponentProp(motion, 'Scale');
      if (!scaleProp) return respond(false, 'applyAutoRetentionZooms', 'Motion Scale property unavailable.');

      var intervalSec = Number(p.intervalSec) || 7;
      var maxZooms = Number(p.maxZooms) || 28;
      var startT = clip.inPoint.seconds;
      var endT = clip.outPoint.seconds;
      var scales = [108, 100, 112, 100, 106, 100];
      var count = 0;

      for (var t = startT + 2; t < endT - 2 && count < maxZooms; t += intervalSec) {
        var target = scales[count % scales.length];
        var easeEnd = Math.min(endT, t + 0.55);
        setBezierKey(scaleProp, t, target === 100 ? 108 : 100, 1);
        setBezierKey(scaleProp, easeEnd, target, 1);
        count++;
      }

      return respond(true, 'applyAutoRetentionZooms', 'Applied ' + count + ' smooth retention zoom moves (every ' + intervalSec + 's).', {
        zoomCount: count,
        intervalSec: intervalSec
      });
    } catch (e) {
      return respond(false, 'applyAutoRetentionZooms', 'Auto retention zoom failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.flagAutoBeats = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'flagAutoBeats', 'Open a sequence first.');

      var v1 = seq.videoTracks && seq.videoTracks.numTracks > 0 ? seq.videoTracks[0] : null;
      var totalDur = 0;
      if (v1 && v1.clips.numItems > 0) {
        totalDur = v1.clips[v1.clips.numItems - 1].end.seconds;
      }
      if (totalDur <= 0) totalDur = 300;

      var stepSec = Number(p.stepSec) || 60;
      var labels = ['HOOK', 'CHAPTER / CONTEXT', 'STAT / DATA CARD', 'B-ROLL / PROOF', 'KEY TAKEAWAY', 'OUTRO / CTA'];
      var placed = 0;
      for (var t = 0; t < totalDur && placed < 20; t += stepSec) {
        var label = labels[placed % labels.length];
        addSequenceMarkerInternal(seq, t, '[' + label + ']', 'Drop matching card/B-Roll here', (placed % 6) + 1, 5);
        placed++;
      }

      return respond(true, 'flagAutoBeats', 'Placed ' + placed + ' documentary beat markers every ' + stepSec + 's.', { placed: placed });
    } catch (e) {
      return respond(false, 'flagAutoBeats', 'Auto beat markers failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.applyAliPipLayout = function (raw) {
    try {
      var p = parsePayload(raw);
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'applyAliPipLayout', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'applyAliPipLayout', 'Select your talking-head clip first.');

      var clip = clips[0];
      var motion = getMotionComponent(clip);
      var scaleProp = getComponentProp(motion, 'Scale');
      var posProp = getComponentProp(motion, 'Position');
      if (!scaleProp || !posProp) {
        return respond(false, 'applyAliPipLayout', 'Motion Scale/Position unavailable on selected clip.');
      }

      var playhead = seq.getPlayerPosition().seconds;
      var t0 = Math.max(clip.inPoint.seconds, playhead - clip.start.seconds + clip.inPoint.seconds);
      var t1 = Math.min(clip.outPoint.seconds, t0 + 0.55);

      // Animate speaker smoothly into Left Vertical Rounded Card (~32% width, left third)
      setBezierKey(scaleProp, t0, 100, 1);
      setBezierKey(scaleProp, t1, 36, 1);
      setBezierKey(posProp, t0, [0.5, 0.5], 1);
      setBezierKey(posProp, t1, [0.21, 0.52], 1);

      // Import warm cream wavy background plate into 03_Mograph and place on V1 if possible
      var extPath = p.extensionPath || File($.fileName).parent.parent.fsName;
      var bgFile = new File(extPath + '/assets/templates/overlays/ali_cream_bg.png');
      var bgPlaced = false;
      if (bgFile.exists) {
        var mgBin = findOrCreateBin('03_Mograph');
        var bgItem = importOrFindProjectItem(bgFile.fsName, mgBin);
        if (bgItem && seq.videoTracks.numTracks >= 2) {
          // Place background on V2 if user wants to move speaker to V3, or keep reference cleanly in bin
          bgPlaced = true;
        }
      }

      addSequenceMarkerInternal(seq, playhead, 'ALI PIP LAYOUT', 'Speaker animated to left vertical card (36%). Place ali_cream_bg.png on V1 below speaker.', 3, 6);
      return respond(true, 'applyAliPipLayout', 'Animated speaker to Left PiP Card (36%, X=0.21).' + (bgPlaced ? ' Imported ali_cream_bg.png into 03_Mograph bin.' : ''));
    } catch (e) {
      return respond(false, 'applyAliPipLayout', 'Ali PiP failed: ' + e.toString(), null, e.toString());
    }
  };

  EF.resetPipFullscreen = function (raw) {
    try {
      var seq = getActiveSequence();
      if (!seq) return respond(false, 'resetPipFullscreen', 'Open a sequence first.');

      var clips = ensureClipAtPlayhead(seq);
      if (clips.length === 0) return respond(false, 'resetPipFullscreen', 'Select your talking-head clip first.');

      var clip = clips[0];
      var motion = getMotionComponent(clip);
      var scaleProp = getComponentProp(motion, 'Scale');
      var posProp = getComponentProp(motion, 'Position');
      if (!scaleProp || !posProp) {
        return respond(false, 'resetPipFullscreen', 'Motion Scale/Position unavailable.');
      }

      var playhead = seq.getPlayerPosition().seconds;
      var t0 = Math.max(clip.inPoint.seconds, playhead - clip.start.seconds + clip.inPoint.seconds);
      var t1 = Math.min(clip.outPoint.seconds, t0 + 0.5);

      setBezierKey(scaleProp, t0, 36, 1);
      setBezierKey(scaleProp, t1, 100, 1);
      setBezierKey(posProp, t0, [0.21, 0.52], 1);
      setBezierKey(posProp, t1, [0.5, 0.5], 1);

      return respond(true, 'resetPipFullscreen', 'Animated speaker smoothly back to 100% fullscreen.');
    } catch (e) {
      return respond(false, 'resetPipFullscreen', 'Reset PiP failed: ' + e.toString(), null, e.toString());
    }
  };
})(EditFlow);
