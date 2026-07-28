const sendSMS = async (to, body) => {
    console.log(`[MOCK SMS] To: ${to}, Body: ${body}`);
    return { sid: 'mock_sid' };
};

export default {
    sendSMS
};
