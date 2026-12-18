const app = require("./app");
const config = require("./config/environment");

app.listen(config.port, () => {
    console.log(`MediConnect API running on http://localhost:${config.port}`);
});