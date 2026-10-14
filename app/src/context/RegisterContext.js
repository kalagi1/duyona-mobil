import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useState } from "react";


const RegisterContext = createContext();


export function RegisterProvider({ children }) {
    const [step, setStep] = useState(1);
    const [data, setData] = useState({});

    useEffect(() => {
        AsyncStorage.getItem("REGISTER_STATE").then(res => {
            if (res) {
                const parsed = JSON.parse(res);
                setStep(parsed.step);
                setData(parsed.data);
            }
        });
    }, []);


    const update = async (newData, nextStep) => {
        const merged = { ...data, ...newData };
        setData(merged);
        setStep(nextStep);
        await AsyncStorage.setItem(
            "REGISTER_STATE",
            JSON.stringify({ step: nextStep, data: merged })
        );
    };


    return (
        <RegisterContext.Provider value={{ step, data, update }}>
            {children}
        </RegisterContext.Provider>
    );
}


export const useRegister = () => useContext(RegisterContext);