const jwt = require("jsonwebtoken");
const lab = require("../config/lab");

// ตัวแปร jwt: secure = ใช้คีย์สุ่มจาก JWT_KEY, weak_secret = คีย์เดาง่ายที่อยู่ใน wordlist
const getKey = () =>
  lab.is("jwt", "weak_secret") ? lab.WEAK_JWT_SECRET : process.env.JWT_KEY;

module.exports.jwtSign = async (payload) => {
  return jwt.sign(
    { username: payload.username, email: payload.email },
    getKey(),
    { algorithm: "HS256", expiresIn: "2h" },
  );
};

module.exports.jwtVerify = async (token) => {
  return jwt.verify(token, getKey(), { algorithms: ["HS256"] });
};
