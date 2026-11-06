import { formFieldStyle } from "../src/theme/formInput";
import { useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from "react-native";
import apiClient from "../src/lib/apiClient";
import { fileToBase64DataUri, postWithMediaFallback } from "../src/lib/mediaUpload";

const PRIMARY = "#A34A38";

export default function EducationForm({
    data,
    onSave,
    allowedDepartments,
    selectedDepartment,
    setSelectedDepartment,
    customField,
    setCustomField,
    onOpenDepartmentSheet,
    departmentSheetVisible = false,
}) {
    const [school, setSchool] = useState(data?.school || "");
    const [degree, setDegree] = useState(data?.degree || "");
    const [field, setField] = useState(data?.field || "");
    const [startYear, setStartYear] = useState(data?.start_year || "");
    const [endYear, setEndYear] = useState(data?.end_year || "");
    const [isContinue, setIsContinue] = useState(data?.is_continue || false);
    const [diplomaFile, setDiplomaFile] = useState(null);
    const [errorMessage, setErrorMessage] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    const pickDiploma = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ["application/pdf", "image/*"],
                copyToCacheDirectory: true,
                multiple: false,
            });

            if (result.canceled) {
                return;
            }

            const file = result.assets?.[0];
            if (!file) {
                return;
            }

            setDiplomaFile({
                uri: file.uri,
                name: file.name || "diploma.pdf",
                mimeType: file.mimeType || "application/pdf",
            });
            setErrorMessage("");
        } catch (err) {
            console.log("Diploma seçilemedi:", err);
        }
    };

    const submit = () => {
        setErrorMessage("");
        setIsSaving(true);
        const finalField =
            selectedDepartment === "__other__"
                ? customField
                : selectedDepartment || field;

        const formData = new FormData();
        formData.append("school", school);
        formData.append("degree", degree || "");
        formData.append("field", finalField || "");
        formData.append("start_year", startYear || "");
        if (!isContinue) {
            formData.append("end_year", endYear || "");
        }
        formData.append("is_continue", isContinue ? "1" : "0");

        if (diplomaFile) {
            formData.append("diploma", {
                uri: diplomaFile.uri,
                name: diplomaFile.name,
                type: diplomaFile.mimeType,
            });
        }

        if (data?.id) {
            formData.append("_method", "PUT");
        }

        const jsonFallback = async () => {
            const body = {
                school,
                degree: degree || "",
                field: finalField || "",
                start_year: startYear || "",
                is_continue: isContinue ? 1 : 0,
            };
            if (!isContinue) body.end_year = endYear || "";
            if (data?.id) body._method = "PUT";
            if (diplomaFile?.uri) {
                body.diploma_base64 = await fileToBase64DataUri(
                    diplomaFile.uri,
                    diplomaFile.name,
                    diplomaFile.mimeType,
                );
            }
            return body;
        };

        const req = postWithMediaFallback({
            path: data ? `/educations/${data.id}` : "/educations",
            form: formData,
            jsonFallback,
        });

        req.then(onSave)
            .catch((err) => {
                const apiMessage =
                    err?.response?.data?.message ||
                    err?.response?.data?.error ||
                    "Kayıt sırasında bir hata oluştu. Lütfen tekrar deneyin.";
                setErrorMessage(apiMessage);
            })
            .finally(() => {
                setIsSaving(false);
            });
    };

    return (
        <View style={styles.root}>
            <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : undefined}
                style={styles.container}
            >
                <View style={styles.sheet}>
                    <ScrollView
                        contentContainerStyle={{ paddingBottom: 20 }}
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={styles.card}>

                        <View style={styles.field}>
                            <Text style={styles.label}>Üniversite / Okul</Text>
                            <TextInput
                                placeholder="Üniversite / Okul"
                                value={school}
                                onChangeText={setSchool}
                                style={formFieldStyle(styles.input, false)}
                                placeholderTextColor="#AAA"
                            />
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>Derece</Text>
                            <TextInput
                                placeholder="Derece (Lisans, YL…)"
                                value={degree}
                                onChangeText={setDegree}
                                style={formFieldStyle(styles.input, false)}
                                placeholderTextColor="#AAA"
                            />
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>Bölüm</Text>
                            <TouchableOpacity
                                style={styles.selectButton}
                                onPress={onOpenDepartmentSheet}
                            >
                                <Text style={styles.selectText}>
                                    {selectedDepartment === "__other__"
                                        ? customField || "Diğer"
                                        : selectedDepartment || "Bölüm seçiniz"}
                                </Text>
                            </TouchableOpacity>
                            {selectedDepartment === "__other__" ? (
                                <TextInput
                                    placeholder="Bölüm giriniz"
                                    value={customField}
                                    onChangeText={setCustomField}
                                    style={formFieldStyle(styles.input, false)}
                                    placeholderTextColor="#AAA"
                                />
                            ) : null}
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>Başlangıç Yılı</Text>
                            <TextInput
                                placeholder="Başlangıç Yılı"
                                keyboardType="numeric"
                                value={startYear}
                                onChangeText={setStartYear}
                                style={formFieldStyle(styles.input, false)}
                                placeholderTextColor="#AAA"
                            />
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>Bitiş Yılı</Text>
                            <TextInput
                                style={formFieldStyle(styles.input, false)}
                                placeholder="Bitiş Yılı"
                                keyboardType="numeric"
                                value={endYear}
                                onChangeText={setEndYear}
                            />
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>Diploma Belgesi</Text>
                            <TouchableOpacity style={styles.uploadBtn} onPress={pickDiploma}>
                                <Text style={styles.uploadText}>
                                    {diplomaFile?.name
                                        ? diplomaFile.name
                                        : data?.diploma_url
                                        ? "Mevcut belge yüklü"
                                        : "Diploma Belgesi Seç"}
                                </Text>
                            </TouchableOpacity>
                            <Text style={styles.uploadHint}>
                                {diplomaFile?.name
                                    ? diplomaFile.name
                                    : data?.diploma_url
                                    ? "Mevcut belge yüklü"
                                    : "Belge seçilmedi"}
                            </Text>
                        </View>

                        {errorMessage ? (
                            <Text style={styles.errorText}>{errorMessage}</Text>
                        ) : null}

                        <TouchableOpacity
                            style={[styles.saveBtn, isSaving ? styles.saveBtnDisabled : null]}
                            onPress={submit}
                            disabled={isSaving}
                        >
                            <Text style={styles.saveText}>
                                {isSaving ? "Kaydediliyor..." : "Kaydet"}
                            </Text>
                        </TouchableOpacity>
                        </View>
                    </ScrollView>

                </View>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        position: "relative",
    },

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
    selectButton: {
        height: 46,
        borderRadius: 12,
        paddingHorizontal: 14,
        backgroundColor: "#F2F2F2",
        justifyContent: "center",
    },
    selectText: {
        color: "#000",
        fontSize: 15,
    },
    uploadBtn: {
        height: 46,
        borderRadius: 12,
        paddingHorizontal: 14,
        backgroundColor: "#EFE6E2",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: "#E2C7BE",
    },
    uploadText: {
        color: "#5C2F22",
        fontSize: 15,
        fontWeight: "600",
    },
    uploadHint: {
        marginTop: 6,
        fontSize: 12,
        color: "#777",
    },
    errorText: {
        color: "#B42318",
        fontSize: 13,
        marginTop: 4,
        marginBottom: 6,
    },

    saveBtn: {
        marginTop: 12,
        height: 50,
        borderRadius: 25,
        backgroundColor: PRIMARY,
        justifyContent: "center",
        alignItems: "center",
    },
    saveBtnDisabled: {
        opacity: 0.7,
    },

    saveText: {
        color: "#FFF",
        fontSize: 16,
        fontWeight: "700",
    },
});
