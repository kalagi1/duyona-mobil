import { router } from "expo-router";
import MemoryGame from "../components/games/MemoryGame";

export default function MemoryGameScreen() {
  return <MemoryGame onBack={() => router.back()} />;
}
