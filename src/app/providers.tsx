"use client";

import { App, ConfigProvider } from "antd";
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#5aa978",
          colorInfo: "#5aa978",
          colorLink: "#438c61",
          borderRadius: 8,
          colorBorder: "rgba(164, 188, 174, 0.58)",
          colorBgBase: "#ffffff",
          fontFamily: '"HarmonyOS Sans SC", "MiSans", "PingFang SC", "Microsoft YaHei", sans-serif',
        },
        components: {
          Button: {
            controlHeight: 42,
            borderRadius: 8,
            primaryShadow: "none",
          },
          Card: {
            borderRadiusLG: 8,
          },
          Drawer: {
            colorBgElevated: "#ffffff",
          },
          Input: {
            activeBorderColor: "#5aa978",
            hoverBorderColor: "#9ebcaa",
          },
          Select: {
            activeBorderColor: "#5aa978",
            hoverBorderColor: "#9ebcaa",
          },
        },
      }}
    >
      <App>{children}</App>
    </ConfigProvider>
  );
}
