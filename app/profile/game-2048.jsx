import { router } from "expo-router";
import Game2048 from "../components/games/Game2048";

export default function Game2048Screen() {
  return <Game2048 onBack={() => router.back()} />;
}
