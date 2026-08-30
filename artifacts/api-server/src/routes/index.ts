import { Router, type IRouter } from "express";
import healthRouter from "./health";
import xNewsRouter from "./x-news";

const router: IRouter = Router();

router.use(healthRouter);
router.use(xNewsRouter);

export default router;
