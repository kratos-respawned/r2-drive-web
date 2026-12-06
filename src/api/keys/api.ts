import apiClient from "../../lib/axios";

export class KeysAPI {
  public static getCheck = {
    key: (userId: string) => ["key-check", userId],
    fn: async (): Promise<string | null> => {
      const response = await apiClient.get<{ check: string | null }>("/api/keys/check");
      return response.data.check;
    },
  };

  static async setCheck(check: string): Promise<void> {
    await apiClient.put("/api/keys/check", { check });
  }
}
