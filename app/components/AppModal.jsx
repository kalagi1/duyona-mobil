import { createContext, useContext, useId } from "react";
import { KeyboardAvoidingView, Modal, Platform, View } from "react-native";
import FeedbackHost from "./FeedbackHost";
import { feedback } from "../src/lib/feedback/store";

const ModalDepth = createContext(0);

// Feedback must be hosted inside the top native modal on iOS as well as Android.
export default function AppModal({ children, visible = true, onRequestClose = undefined, avoidKeyboard = false, ...props }) {
  const depth = useContext(ModalDepth) + 1;
  const hostId = useId();
  return <Modal {...props} visible={visible} onRequestClose={() => {
    if (!feedback.handleBack(hostId)) onRequestClose?.();
  }}>
    <ModalDepth.Provider value={depth}>
      <View style={{ flex: 1 }}>
        {avoidKeyboard ? <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>{children}</KeyboardAvoidingView> : children}
        {visible ? <FeedbackHost hostId={hostId} depth={depth} /> : null}
      </View>
    </ModalDepth.Provider>
  </Modal>;
}
