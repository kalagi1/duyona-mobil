import { formFieldStyle } from "../src/theme/formInput";
import { useState } from "react";
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";

export default function CertificateForm({ data, onSave }) {
  const [title, setTitle] = useState(data?.title || "");
  const [org, setOrg] = useState(data?.organization || "");
  const [year, setYear] = useState(data?.year || "");

    const submit = async () => {
        if (data?.id) {
            await apiClient.put(`/profile/certificates/${data.id}`, {
                title,
                organization: org,
                year,
            });
        } else {
            // CREATE
            await apiClient.post("/profile/certificates", {
                title,
                organization: org,
                year,
            });
        }

        onSave && onSave();
    };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.container}
    >
      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: 20 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Sertifika Adı */}
          <View style={styles.field}>
            <Text style={styles.label}>Sertifika Adı</Text>
            <TextInput
              placeholder="Örn: Bilişsel Davranışçı Terapi"
              value={title}
              onChangeText={setTitle}
              style={formFieldStyle(styles.input, false)}
              placeholderTextColor="#AAA"
            />
          </View>

          {/* Kurum */}
          <View style={styles.field}>
            <Text style={styles.label}>Veren Kurum</Text>
            <TextInput
              placeholder="Örn: Türk Psikologlar Derneği"
              value={org}
              onChangeText={setOrg}
              style={formFieldStyle(styles.input, false)}
              placeholderTextColor="#AAA"
            />
          </View>

          {/* Yıl */}
          <View style={styles.field}>
            <Text style={styles.label}>Yıl</Text>
            <TextInput
              placeholder="2024"
              value={year}
              onChangeText={setYear}
              keyboardType="numeric"
              style={formFieldStyle(styles.input, false)}
              placeholderTextColor="#AAA"
            />
          </View>
        </ScrollView>

        {/* Kaydet */}
        <TouchableOpacity style={styles.saveBtn} onPress={submit}>
          <Text style={styles.saveText}>Kaydet</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({

  sheet: {
    backgroundColor: "#F6F6F6",
    padding: 16,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "95%", // 🔥 BU ÇOK ÖNEMLİ
  },

  header: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 16,
  },

  field: {
    marginBottom: 14,
  },

  label: {
    fontSize: 13,
    color: "#666",
    marginBottom: 6,
    fontWeight: "500",
  },

  input: {
    height: 46,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: "#F2F2F2",
    fontSize: 15,
    color: "#000",
  },

  saveBtn: {
    marginTop: 12,
    height: 50,
    borderRadius: 25,
    backgroundColor: PRIMARY,
    justifyContent: "center",
    alignItems: "center",
  },

  saveText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "700",
  },
});
