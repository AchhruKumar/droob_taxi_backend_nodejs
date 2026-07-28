import bcrypt from 'bcrypt'

const generateHashedPassword = async () => {
    try {
        const randomPassword = Math.random().toString(36).slice(-8); // Generate an 8-character random string
        const hashedPassword = await bcrypt.hash(randomPassword, 10); // Hash the password with 10 salt rounds
        return { randomPassword, hashedPassword };
    } catch (error) {
        console.error("Error generating hashed password:", error);
        throw error;
    }
};

const checkPassword = async (plainTextPassword, hashedPassword) => {
    const isMatch = await bcrypt.compare(plainTextPassword, hashedPassword);
    return isMatch;
};

export {
    checkPassword,
    generateHashedPassword
}