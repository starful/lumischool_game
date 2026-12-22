/* Short game reactions. Story videos intentionally have no voiceover. */
window.GameVoice = (() => {
  const base = new URL('../audio/voices/', document.currentScript.src);
  const events = {
    "hwiri": {
        "enter": "whiri_ro-ro/hwiri_raid_enter.wav",
        "skill": "whiri_ro-ro/hwiri_skill_use.wav",
        "help": "whiri_ro-ro/hwiri_ally_help.wav",
        "hurt": "whiri_ro-ro/hwiri_damage_taken.wav",
        "win": "whiri_ro-ro/hwiri_victory.wav"
    },
    "mungge": {
        "skill": "mungae_seohee/mungge_skill_use.wav",
        "help": "mungae_seohee/mungge_ally_help.wav",
        "enter": "mungae_seohee/mungge_raid_enter.wav",
        "hurt": "mungae_seohee/mungge_damage_taken.wav",
        "win": "mungae_seohee/mungge_victory.wav"
    },
    "system": {
        "select": "system_gaeul/system_raid_select.wav",
        "new": "system_gaeul/system_new_spirit_acquired.wav",
        "enhance": "system_gaeul/system_enhancement_success.wav",
        "start": "system_gaeul/system_battle_start.wav",
        "win": "system_gaeul/system_victory.wav"
    }
};
  const stories = {
    "pong": [
        "pong_story_juwan/pong_story_tree_hollow_breeze.wav",
        "pong_story_juwan/pong_story_sneeze_commotion.wav",
        "pong_story_juwan/pong_story_bird_in_fog.wav",
        "pong_story_juwan/pong_story_school_beyond_forest.wav",
        "pong_story_juwan/pong_story_departure.wav",
        "pong_story_juwan/pong_story_first_school_bell.wav",
        "pong_story_juwan/pong_story_missing_note.wav",
        "pong_story_juwan/pong_story_storeroom_footprints.wav",
        "pong_story_juwan/pong_story_locked_door.wav",
        "pong_story_juwan/pong_story_dust_cloud_raid.wav",
        "pong_story_juwan/pong_story_wind_trail.wav",
        "pong_story_juwan/pong_story_chosen_breeze.wav"
    ],
    "hwiri": [
        "hwiri_story_roro/hwiri_story_wind_valley_morning.wav",
        "hwiri_story_roro/hwiri_story_hurried_greeting.wav",
        "hwiri_story_roro/hwiri_story_hill_mailbox.wav",
        "hwiri_story_roro/hwiri_story_school_invitation.wav",
        "hwiri_story_roro/hwiri_story_wind_stairs.wav",
        "hwiri_story_roro/hwiri_story_first_class_bell.wav",
        "hwiri_story_roro/hwiri_story_missing_ribbon.wav",
        "hwiri_story_roro/hwiri_story_small_dust_cloud.wav",
        "hwiri_story_roro/hwiri_story_closed_storeroom.wav",
        "hwiri_story_roro/hwiri_story_dust_cloud_raid.wav",
        "hwiri_story_roro/hwiri_story_wind_trail.wav",
        "hwiri_story_roro/hwiri_story_chosen_pace.wav"
    ],
    "mungge": [
        "mungge_story_seohee/mungge_story_cloud_garden_puddle.wav",
        "mungge_story_seohee/mungge_story_seed_in_rain.wav",
        "mungge_story_seohee/mungge_story_cloud_peek.wav",
        "mungge_story_seohee/mungge_story_school_letter.wav",
        "mungge_story_seohee/mungge_story_leaving_garden.wav",
        "mungge_story_seohee/mungge_story_classroom_droplet.wav",
        "mungge_story_seohee/mungge_story_pond_reflection.wav",
        "mungge_story_seohee/mungge_story_small_dust_cloud.wav",
        "mungge_story_seohee/mungge_story_doorstep_droplet.wav",
        "mungge_story_seohee/mungge_story_dust_cloud_raid.wav",
        "mungge_story_seohee/mungge_story_clear_window.wav",
        "mungge_story_seohee/mungge_story_little_cloud.wav"
    ]
};
  let playing = null, last = -Infinity;
  const recent = new Map();
  function enabled() {
    if (window.Sfx) return Sfx.on;
    try { return localStorage.getItem('lumina-sound') !== 'off'; } catch { return true; }
  }
  function stop() {
    if (playing) { playing.pause(); playing = null; }
  }
  function resetLanguage() {
    stop();
    recent.clear();
    last = -Infinity;
  }
  function start(file, language = window.LuminaI18n?.language) {
    const localized = ['en', 'ja', 'zh-CN'].includes(language);
    const path = localized ? language + '/' + file : file;
    const audio = new Audio(new URL(path, base).href);
    audio.volume = .42;
    stop(); playing = audio;
    audio.onended = () => { if (playing === audio) playing = null; };
    return audio.play().then(() => true, error => {
      if (playing !== audio) return false;
      playing = null;
      if (localized && (audio.error || error.name === 'NotSupportedError')) {
        return start(file, 'ko');
      }
      console.warn('Voice playback failed', error);
      return false;
    });
  }
  function preview(who, event) {
    const file = events[who]?.[event ?? (who === 'system' ? 'select' : 'enter')];
    if (typeof file !== 'string' || !enabled()) return Promise.resolve(false);
    return start(file);
  }
  function play(who, event) {
    const file = events[who]?.[event];
    if (typeof file !== "string" || !enabled()) return;
    if (window.parent !== window) {
      window.parent.postMessage({ type: 'lumina-voice', who, event }, '*');
      return;
    }
    const now = performance.now(), key = who + ':' + event;
    if (now - last < 2400 || now - (recent.get(key) ?? -Infinity) < 12000) return;
    last = now; recent.set(key, now);
    return start(file);
  }
  function chapter(n, sid = 'pong') {
    const file = stories[sid]?.[n - 1];
    if (!Number.isInteger(n) || typeof file !== 'string' || !enabled()) return;
    const key = file, now = performance.now();
    if (now - (recent.get(key) ?? -Infinity) < 10000) return;
    recent.set(key, now);
    return start(file);
  }
  return { play, stop, preview, chapter, resetLanguage };
})();
