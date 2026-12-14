export const generatePassword = async (length, type) => {
    const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const numbers = "0123456789";
    let password = "";
    if (type === "password") {
        for (let i = 0; i < length; i++) {
            const randomIndex = Math.floor(Math.random() * charset.length);
            password += charset[randomIndex];
        }
        return password;
    }
    if (type === "pin") {
        for (let i = 0; i < length; i++) {
            const randomIndex = Math.floor(Math.random() * numbers.length);
            password += numbers[randomIndex];
        }
        return password;
    }
};
export const generateUniqueResId = async (prefix = 'RecBy', suffix = 'sx', length = 8) => {
    const timestamp = Date.now().toString();
    const x = `${Number(timestamp) * 3}`;
    const y = x.substring(0, 7);
    const randomAlpha = Math.random().toString(36).substring(2, length);
    const uniqueId = `${prefix}${y}$${randomAlpha}${suffix}`;
    return uniqueId;
};
export const generateUniqueTID = async (length = 8) => {
    const randomAlpha = Math.random().toString(36).substring(2, length);
    return randomAlpha;
};
//# sourceMappingURL=handlePassword.js.map