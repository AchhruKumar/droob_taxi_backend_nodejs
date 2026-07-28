import mqtt from 'mqtt';

// MQTT Broker URL (Replace with your actual NanoMQ server address)
const MQTT_BROKER_URL = 'mqtt://localhost:1883';

// MQTT Client Options
const options = {
    clientId: `mqtt_client_${Math.random().toString(16).slice(3)}`,
    clean: true,
    connectTimeout: 4000,
    reconnectPeriod: 1000, // Reconnect after 1 sec if disconnected
};

// Create a Singleton MQTT Client
const mqttClient = mqtt.connect(MQTT_BROKER_URL, options);

// Handle Connection Events
mqttClient.on('connect', () => {
    console.log('✅ Connected to MQTT broker');
});

mqttClient.on('error', (err) => {
    console.error('❌ MQTT Connection Error:', err);
});

mqttClient.on('reconnect', () => {
    console.log('♻️ Reconnecting to MQTT broker...');
});

mqttClient.on('close', () => {
    console.log('🚫 Disconnected from MQTT broker');
});

// Subscribe to a Topic
const subscribeToTopic = (topic) => {
    mqttClient.subscribe(topic, (err) => {
        if (err) {
            console.error(`❌ Subscription Error: ${topic}`, err);
        } else {
            console.log(`📡 Subscribed to topic: ${topic}`);
        }
    });
};

// Publish a Message
const publishMessage = (topic, message) => {
    mqttClient.publish(topic, message, { qos: 1 }, (err) => {
        if (err) {
            console.error(`❌ Publish Error: ${topic}`, err);
        } else {
            console.log(`📩 Message sent to ${topic}: ${message}`);
        }
    });
};

// Handle Incoming Messages
mqttClient.on('message', (topic, message) => {
    console.log(`📥 Received message on ${topic}: ${message.toString()}`);
});

// Export the Client for Use in Other Files
export { mqttClient, subscribeToTopic, publishMessage };
