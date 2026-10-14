import { router } from "expo-router";
import BreathLeaf from "../components/games/BreathLeaf";

export default function SonYaprakScreen() {
  return <BreathLeaf onBack={() => router.back()} />;
}
