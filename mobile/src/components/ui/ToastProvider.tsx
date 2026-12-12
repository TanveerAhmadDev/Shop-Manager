import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

import Toast, { type ToastType } from "./Toast";

type ToastContextType = {
  showToast: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextType | undefined>(undefined);

type Props = {
  children: ReactNode;
};

export function ToastProvider({ children }: Props) {
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  const [type, setType] = useState<ToastType>("success");

  const showToast = useCallback(
    (newMessage: string, newType: ToastType = "success") => {
      setMessage(newMessage);
      setType(newType);
      setVisible(true);
    },
    [],
  );

  const hideToast = useCallback(() => {
    setVisible(false);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      <Toast
        visible={visible}
        message={message}
        type={type}
        onHide={hideToast}
      />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast must be used inside ToastProvider");
  }

  return context;
}
