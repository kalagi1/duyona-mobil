import { StyleSheet, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { WebView } from "react-native-webview";

export default function YoutubeVideo({ videoId }) {
  const embedUrl = `https://www.youtube.com/embed/${videoId}?playsinline=1&controls=1&rel=0`;

  return (
    <View style={{height : 350}}>
      <WebView
        source={{ uri: embedUrl }}
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
        renderLoading={() => (
          <SnakeLoader size="large" style={{ marginTop: 40 }} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 220, // ihtiyaca göre
    width: "100%",
    borderRadius: 12,
    overflow: "hidden",
  },
});