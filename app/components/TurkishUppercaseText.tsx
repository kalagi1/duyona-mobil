import React, { Children, cloneElement, forwardRef, isValidElement, type ReactNode } from "react";
import { StyleSheet, Text, type TextProps } from "react-native";

function uppercaseChildren(children: ReactNode): ReactNode {
  return Children.map(children, child => {
    if (typeof child === "string") return child.toLocaleUpperCase("tr-TR");
    if (isValidElement<{ children?: ReactNode }>(child) && child.props.children != null) {
      return cloneElement(child, {}, uppercaseChildren(child.props.children));
    }
    return child;
  });
}

// Native textTransform uses the device locale. Convert Turkish titles explicitly.
export default forwardRef<Text, TextProps>(function TurkishUppercaseText({ style, children, ...props }, ref) {
  const uppercase = StyleSheet.flatten(style)?.textTransform === "uppercase";
  return <Text {...props} ref={ref} style={uppercase ? [style, { textTransform: "none" }] : style}>
    {uppercase ? uppercaseChildren(children) : children}
  </Text>;
});
