import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import messengerRouter from "./messenger";
import presenceRouter from "./presence";
import giftsRouter from "./gifts";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use("/messenger", messengerRouter);
router.use("/messenger", giftsRouter);
router.use(presenceRouter);

export default router;
