const { UnauthorizedError } = require("../helper/customErrors");
const { bcryptHash } = require("../helper/bcrypt");
const lab = require("../config/lab");

//* Current User
const currentUser = async (req, res, next) => {
  try {
    const { loggedUser } = req;
    if (!loggedUser) throw new UnauthorizedError();

    loggedUser.dataValues.email = req.headers.email;
    delete req.headers.email;

    res.json({ user: loggedUser });
  } catch (error) {
    next(error);
  }
};

//* Update User
const updateUser = async (req, res, next) => {
  try {
    const { loggedUser } = req;
    if (!loggedUser) throw new UnauthorizedError();

    const user = req.body.user ?? {};
    const { password } = user;

    // ตัวแปร profile_update:
    //   secure          = รับเฉพาะ field ที่อนุญาต
    //   mass_assignment = รับทุก field ที่ client ส่งมา (รวมถึง role)
    const vulnerable = lab.is("profile_update", "mass_assignment");
    const allowed = vulnerable
      ? Object.keys(user).filter((k) => !["password", "id"].includes(k))
      : ["username", "email", "bio", "image"];

    for (const key of allowed) {
      if (user[key] !== undefined) loggedUser[key] = user[key];
    }

    if (password) {
      loggedUser.password = await bcryptHash(password);
    }

    await loggedUser.save();

    res.json({ user: loggedUser });
  } catch (error) {
    next(error);
  }
};

module.exports = { currentUser, updateUser };
