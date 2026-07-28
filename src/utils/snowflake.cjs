const snowflake = require('snowflake-id').default

let snowflakeInstance = new snowflake({
    mid: 1,
    offset: 1735689600000, // start from 1 January 2025
});

const generateSnowflakeID = () => {
    return snowflakeInstance.generate()
}

module.exports =  generateSnowflakeID
