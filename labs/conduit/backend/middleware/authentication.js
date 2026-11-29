const { UnauthorizedError } = require("../helper/customErrors");
const { jwtVerify } = require("../helper/jwt");
const { User } = require("../models");

const verifyToken = async (req, res, next) => {
  try {
    const { headers } = req;
    if (!headers.authorization) return next();

    const token = headers.authorization.split(" ")[1];
    if (!token) throw new UnauthorizedError();

    let userVerified;
    try {
      userVerified = await jwtVerify(token);
    } catch {
      throw new UnauthorizedError();
    }

    const user = await User.findOne({
      attributes: { exclude: ["email"] },
      where: { email: userVerified.email },
    });
    if (!user) throw new UnauthorizedError();

    headers.email = userVerified.email;
    user.dataValues.token = token;
    req.loggedUser = user;

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = verifyToken;
