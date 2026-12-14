// Exercise registry: one renderer per exercise type. Each renderer registers a
// grader with the player via onWire({ready, grade}) whenever its answer changes.
import type { Exercise } from "../../../../shared/schemas";
import { speak } from "../../audio";
import { WriteChar } from "../WriteChar";
import { BuildChar } from "./BuildChar";
import { ChoiceGloss } from "./ChoiceGloss";
import { ChoiceWord } from "./ChoiceWord";
import { Cloze } from "./Cloze";
import { sentenceText } from "./common";
import { EtymCard } from "./EtymCard";
import { ListenChoice } from "./ListenChoice";
import { ListenTiles } from "./ListenTiles";
import { MatchPairs } from "./MatchPairs";
import { PatternCard } from "./PatternCard";
import { Pick } from "./Pick";
import { RadicalCard } from "./RadicalCard";
import { SoundCard } from "./SoundCard";
import { TranslateToEn } from "./TranslateToEn";
import { TranslateToZh } from "./TranslateToZh";
import type { Status, Wire } from "./types";
import { ZhuyinType } from "./ZhuyinType";

export type { Grade, Props, Status, Wire } from "./types";

export function ExerciseView({
  exercise,
  status,
  onWire,
}: {
  exercise: Exercise;
  status: Status;
  onWire: (w: Wire) => void;
}) {
  switch (exercise.type) {
    case "translate_to_zh":
      return <TranslateToZh exercise={exercise} status={status} onWire={onWire} />;
    case "translate_to_en":
      return <TranslateToEn exercise={exercise} status={status} onWire={onWire} />;
    case "listen_tiles":
      return <ListenTiles exercise={exercise} status={status} onWire={onWire} />;
    case "cloze":
      return <Cloze exercise={exercise} status={status} onWire={onWire} />;
    case "match_pairs":
      return <MatchPairs exercise={exercise} status={status} onWire={onWire} />;
    case "choice_gloss":
      return <ChoiceGloss exercise={exercise} status={status} onWire={onWire} />;
    case "choice_word":
      return <ChoiceWord exercise={exercise} status={status} onWire={onWire} />;
    case "write_char":
      return <WriteChar exercise={exercise} status={status} onWire={onWire} />;
    case "sound_card":
      return <SoundCard exercise={exercise} status={status} onWire={onWire} />;
    case "listen_choice":
      return <ListenChoice exercise={exercise} status={status} onWire={onWire} />;
    case "etym_card":
      return <EtymCard exercise={exercise} status={status} onWire={onWire} />;
    case "pattern_card":
      return <PatternCard exercise={exercise} status={status} onWire={onWire} />;
    case "pick":
      return <Pick exercise={exercise} status={status} onWire={onWire} />;
    case "radical_card":
      return <RadicalCard exercise={exercise} status={status} onWire={onWire} />;
    case "build_char":
      return <BuildChar exercise={exercise} status={status} onWire={onWire} />;
    case "zhuyin_type":
      return <ZhuyinType exercise={exercise} status={status} onWire={onWire} />;
    case "speak":
      return null; // retired; the player filters these out before they get here
  }
}

/** Teaching cards: nothing to grade, the bar just says Continue. */
export function isCard(e: Exercise): boolean {
  return (
    e.type === "etym_card" ||
    e.type === "pattern_card" ||
    e.type === "sound_card" ||
    e.type === "radical_card"
  );
}

/** Replay whatever this exercise says out loud (the R key). */
export function replayExercise(e: Exercise): void {
  if ("sentence" in e) void speak(e.sentence.audio, sentenceText(e.sentence));
  else if (e.type === "sound_card") void speak(e.audio, e.word.t);
  else if (e.type === "choice_gloss") void speak(e.audio, e.word.t);
  else if (e.type === "listen_choice") void speak(e.audio, e.text);
  else if (e.type === "pick" && e.say) void speak(undefined, e.say);
  else if (e.type === "zhuyin_type") void speak(undefined, e.word.t);
}
