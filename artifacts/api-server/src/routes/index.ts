import { Router, type IRouter } from "express";
import healthRouter from "./health";
import replicateRouter from "./replicate";
import xNewsRouter from "./x-news";

const router: IRouter = Router();

router.use(healthRouter);
router.use(replicateRouter);
router.use(xNewsRouter);

export default router;
